-- Pure database monitoring: does not send email, change deadlines or complete tasks.
CREATE OR REPLACE FUNCTION work_runtime.cell_text(values_json jsonb,definition jsonb,names text[])
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE n text; p int; v jsonb;
BEGIN
 FOREACH n IN ARRAY names LOOP
  SELECT ordinality::int-1 INTO p FROM jsonb_array_elements_text(definition->'headers') WITH ORDINALITY h(value,ordinality) WHERE value=n LIMIT 1;
  IF p IS NOT NULL THEN v:=values_json->p; IF jsonb_typeof(v)='object' AND v ? '$date' THEN RETURN to_char((v->>'$date')::timestamptz AT TIME ZONE 'Asia/Bangkok','YYYY-MM-DD'); END IF; IF nullif(v#>>'{}','') IS NOT NULL THEN RETURN v#>>'{}'; END IF; END IF;
 END LOOP; RETURN '';
END $$;
CREATE OR REPLACE FUNCTION work_runtime.reference_snapshot(reference text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE r work_runtime.work_refs; t work_runtime.tasks; q work_runtime.assignment_requests; s jsonb; d jsonb; vals jsonb; revision bigint; due text; result jsonb;
BEGIN
 SELECT * INTO r FROM work_runtime.work_refs WHERE ref=reference; IF NOT FOUND THEN RETURN NULL; END IF;
 IF r.task_id IS NOT NULL OR r.request_id IS NOT NULL THEN
  SELECT * INTO t FROM work_runtime.tasks WHERE id=r.task_id OR request_id=r.request_id LIMIT 1;
  IF FOUND THEN s:=t.payload::jsonb; RETURN jsonb_build_object('title',s->>'title','status',t.status,'due',s->>'dueDate','owner',t.owner,'sender',s#>>'{origin,submittedBy}','reviewer',s#>>'{approval,reviewer}','approval',s->'approval','progress',s->'progress','blocker',s->>'blocker','updated',t.updated_at,'lastProgress',coalesce(s->>'progressUpdatedAt',s->>'createdAt'),'revision',t.revision,'task',t.id,'request',t.request_id,'department',t.department); END IF;
  SELECT * INTO q FROM work_runtime.assignment_requests WHERE id=r.request_id; IF NOT FOUND THEN RETURN NULL; END IF;
  s:=q.payload::jsonb; RETURN jsonb_build_object('title',s#>>'{brief,outcome}','status',q.state,'due',coalesce(s#>>'{acceptance,agreedDate}',s#>>'{brief,requestedDate}'),'owner',s#>>'{acceptance,ownerEmail}','sender',q.sender,'department',q.department,'head',s#>>'{acceptance,actor}','recipient',s#>>'{brief,work,recipientEmail}','heads',s->'receivingHeads','options',s#>'{brief,work}','updated',q.updated_at,'created',q.created_at,'revision',q.revision);
 END IF;
 s:=r.source_json::jsonb;
 IF s->>'system'='Marketing' THEN
  SELECT rr.cell_values,dd.definition,rr.revision INTO vals,d,revision FROM marketing_runtime.records rr JOIN marketing_runtime.table_definitions dd USING(dataset_id,table_name) WHERE rr.dataset_id='live' AND rr.table_name=s->>'table' AND rr.record_id=s->>'id';
 ELSIF s->>'system'='Sales & Operations' THEN
  SELECT rr.cell_values,dd.definition,rr.revision INTO vals,d,revision FROM sales_runtime.records rr JOIN sales_runtime.table_definitions dd USING(dataset_id,table_name) WHERE rr.dataset_id='live' AND rr.table_name=s->>'table' AND rr.record_id=s->>'id';
 END IF;
 IF vals IS NULL THEN RETURN NULL; END IF;
 due:=work_runtime.cell_text(vals,d,ARRAY['Deadline','Due Date','Draft Due','Publish Date','Trip Start','Start Date']);
 BEGIN IF due<>'' THEN due:=to_char(due::date,'YYYY-MM-DD'); END IF; EXCEPTION WHEN OTHERS THEN due:=''; END;
 RETURN jsonb_build_object('title',work_runtime.cell_text(vals,d,ARRAY['Task Description','Task','Topic / Campaign','Project Name','Project / Inquiry','Itinerary Title','Trip Name']),'status',work_runtime.cell_text(vals,d,ARRAY['Status','Prior/Status','Operation Stage','Current Stage']),'due',due,'owner',work_runtime.cell_text(vals,d,ARRAY['Assigned Email','Assigned To','Owner','OP Owner','Sales Owner']),'revision',revision);
END $$;
CREATE OR REPLACE FUNCTION work_runtime.monitor_work()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET statement_timeout='25s' AS $$
DECLARE f work_runtime.work_followups; r work_runtime.work_refs; t work_runtime.tasks; q work_runtime.assignment_requests; s jsonb; p jsonb; o jsonb; a jsonb; due timestamptz; at timestamptz:=now(); finished boolean; st text; owner text; kind text; key text; receipt jsonb; next_payload jsonb; slot text; notifications int:=0;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('localalike:work-monitor',0)) THEN RETURN jsonb_build_object('running',true); END IF;
 INSERT INTO work_runtime.work_refs(ref,source_json,request_id,created_at) SELECT 'request:'||id,jsonb_build_object('system','Local Alike','table','Requests','id',id)::text,id,created_at FROM work_runtime.assignment_requests WHERE state<>'draft' ON CONFLICT DO NOTHING;
 FOR f IN SELECT * FROM work_runtime.work_followups WHERE status IN ('active','paused','closed') ORDER BY ref,id FOR UPDATE SKIP LOCKED LOOP
  s:=work_runtime.reference_snapshot(f.ref); IF s IS NULL THEN CONTINUE; END IF; p:=f.payload::jsonb;st:=coalesce(s->>'status','');finished:=lower(st) IN ('done','completed','posted','published','cancelled','canceled','closed','archived','withdrawn','declined');next_payload:=p;
  IF finished AND f.status<>'closed' THEN next_payload:=p||jsonb_build_object('status','closed','closedByTask',true,'resumeStatus',f.status,'nextAt','');
  ELSIF NOT finished AND f.status='closed' AND coalesce((p->>'closedByTask')::boolean,false) THEN next_payload:=p||jsonb_build_object('status',coalesce(p->>'resumeStatus','active'),'closedByTask',false);
  END IF;
  IF next_payload->>'status'='active' THEN
   a:=p->'schedule';due:=NULL;
   IF a->>'mode' IN ('date','recurring') THEN due:=(a->>'at')::timestamptz;
    IF a->>'mode'='recurring' AND nullif(p->>'lastAt','') IS NOT NULL THEN due:=due+greatest(0,floor(extract(epoch FROM ((p->>'lastAt')::timestamptz-due))/((a->>'intervalDays')::int*86400))+1)*((a->>'intervalDays')::int)*interval '1 day'; END IF;
   ELSIF nullif(s->>'due','') IS NOT NULL AND a->>'mode'<>'none' THEN
    due:=((s->>'due')::date+time '09:00') AT TIME ZONE 'Asia/Bangkok';
    IF a->>'mode'='before' THEN due:=due-(a->>'days')::int*interval '1 day'; ELSIF a->>'mode'='overdue' THEN due:=due+interval '1 day'; END IF;
   END IF;
   next_payload:=next_payload||jsonb_build_object('nextAt',CASE WHEN due IS NULL THEN '' ELSE to_char(due AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END);
   IF due<=at AND coalesce((a->>'reminders')::boolean,false) THEN
    slot:=due::text;IF a->>'mode'='recurring' THEN slot:=(floor(extract(epoch FROM (at-due))/((a->>'intervalDays')::int*86400)))::text||':'||due::text;END IF;
    INSERT INTO work_runtime.work_notices(id,recipient,ref,kind,due_at,created_at) VALUES(md5(f.id||':'||(p->'schedule')::text||':'||coalesce(p->>'lastAt','')||':'||slot),f.owner,f.ref,'followup',due::text,at::text) ON CONFLICT DO NOTHING;
   END IF;
  END IF;
  IF next_payload<>p THEN
   next_payload:=next_payload||jsonb_build_object('revision',f.revision+1,'updatedAt',at::text);
   key:='system:'||md5(f.id||':'||f.revision||':'||next_payload::text);
   INSERT INTO work_runtime.work_duty_receipts(mutation,actor,fingerprint,entity,revision,recorded_at) VALUES(key,'system:work-monitor',md5(next_payload::text),f.id,f.revision+1,at::text) ON CONFLICT DO NOTHING;
   INSERT INTO work_runtime.work_duty_events(mutation,ref,owner,action,details_json,recorded_at) VALUES(key,f.ref,f.owner,CASE WHEN next_payload->>'status'='closed' THEN 'closed_with_original' WHEN f.status='closed' THEN 'reopened_with_original' ELSE 'relative_schedule_recalculated' END,next_payload::text,at::text) ON CONFLICT DO NOTHING;
   UPDATE work_runtime.work_followups SET status=next_payload->>'status',next_at=coalesce(next_payload->>'nextAt',''),revision=f.revision+1,payload=next_payload::text,updated_at=at::text WHERE id=f.id;
  END IF;
 END LOOP;
 FOR r IN SELECT * FROM work_runtime.work_refs WHERE request_id IS NOT NULL LOOP
  s:=work_runtime.reference_snapshot(r.ref);IF s IS NULL THEN CONTINUE;END IF;st:=s->>'status';
  SELECT payload::jsonb#>'{brief,work}' INTO o FROM work_runtime.assignment_requests WHERE id=r.request_id;
  IF st IN ('submitted','clarifying','awaiting_acceptance') AND nullif(o->>'acceptanceHours','') IS NOT NULL AND (s->>'created')::timestamptz+(o->>'acceptanceHours')::int*interval '1 hour'<=at THEN
   FOR owner IN SELECT DISTINCT x FROM unnest(ARRAY[CASE WHEN nullif(s->>'recipient','') IS NOT NULL THEN s->>'recipient' ELSE 'department:'||(s->>'department') END,s->>'sender']) x WHERE nullif(x,'') IS NOT NULL LOOP
    INSERT INTO work_runtime.work_notices(id,recipient,ref,kind,due_at,created_at) VALUES(md5(r.ref||':accept:'||owner||':'||(s->>'revision')),owner,r.ref,'acceptance',at::text,at::text) ON CONFLICT DO NOTHING;
   END LOOP;
  END IF;
  IF nullif(s->>'owner','') IS NULL AND st IN ('accepted','Pending') AND nullif(o->>'unassignedHours','') IS NOT NULL AND (s->>'updated')::timestamptz+(o->>'unassignedHours')::int*interval '1 hour'<=at THEN
   owner:='department:'||(s->>'department');
   IF nullif(owner,'') IS NOT NULL THEN INSERT INTO work_runtime.work_notices(id,recipient,ref,kind,due_at,created_at) VALUES(md5(r.ref||':unassigned:'||(s->>'revision')),owner,r.ref,'unassigned',at::text,at::text) ON CONFLICT DO NOTHING;END IF;
  END IF;
  IF s ? 'task' THEN
   SELECT * INTO t FROM work_runtime.tasks WHERE id=s->>'task';
   SELECT details_json::jsonb INTO receipt FROM work_runtime.task_receipts WHERE entity=t.id AND revision=t.revision LIMIT 1;
   o:=CASE WHEN t.payload::jsonb ? 'monitoring' THEN t.payload::jsonb->'monitoring' ELSE o END;
   kind:=CASE WHEN receipt->>'action' IN ('remind','request_update') THEN 'update_requested' WHEN st='Submitted for review' THEN 'review' WHEN st='Blocked' THEN 'blocker' WHEN receipt->>'action'='extension' THEN 'extension' WHEN receipt->>'action' IN ('remind','request_update') THEN 'update_requested' WHEN receipt->>'action'='revise' THEN 'revision' WHEN receipt->>'action'='approve' OR st='Done' AND receipt->>'before'<>'Done' THEN 'completed' WHEN receipt->>'action'='configure' THEN 'assignment_changed' ELSE NULL END;
   IF kind IS NOT NULL THEN
    owner:=CASE WHEN kind='review' THEN s->>'reviewer' WHEN kind IN ('revision','assignment_changed','update_requested') THEN s->>'owner' ELSE s->>'sender' END;
    IF nullif(owner,'') IS NOT NULL THEN INSERT INTO work_runtime.work_notices(id,recipient,ref,kind,due_at,created_at) VALUES(md5(r.ref||':'||kind||':'||CASE WHEN kind='review' THEN coalesce(s#>>'{approval,submissionFingerprint}',s#>>'{approval,submissionRevision}',t.revision::text) ELSE t.revision::text END||':'||owner),owner,r.ref,kind,coalesce(s->>'due',''),at::text) ON CONFLICT DO NOTHING;END IF;
   END IF;
   IF st NOT IN ('Done','Cancelled') THEN
    IF nullif(s->>'due','') IS NOT NULL AND (s->>'due')::date<(at AT TIME ZONE 'Asia/Bangkok')::date THEN
     FOR owner IN SELECT DISTINCT x FROM unnest(ARRAY[s->>'owner',s->>'sender','department:'||(s->>'department')]) x WHERE nullif(x,'') IS NOT NULL LOOP
      INSERT INTO work_runtime.work_notices(id,recipient,ref,kind,due_at,created_at) VALUES(md5(r.ref||':overdue:'||(s->>'due')||':'||owner),owner,r.ref,'overdue',s->>'due',at::text) ON CONFLICT DO NOTHING;
     END LOOP;
    END IF;
    IF nullif(o->>'progressHours','') IS NOT NULL AND nullif(s->>'owner','') IS NOT NULL AND (s->>'lastProgress')::timestamptz+(o->>'progressHours')::int*interval '1 hour'<=at THEN
     INSERT INTO work_runtime.work_notices(id,recipient,ref,kind,due_at,created_at) VALUES(md5(r.ref||':stale:'||(s->>'lastProgress')||':'||(o->>'progressHours')),s->>'owner',r.ref,'progress',at::text,at::text) ON CONFLICT DO NOTHING;
    END IF;
   END IF;
  END IF;
 END LOOP;
 RETURN jsonb_build_object('checkedAt',at);
END $$;
REVOKE ALL ON FUNCTION work_runtime.cell_text(jsonb,jsonb,text[]),work_runtime.reference_snapshot(text),work_runtime.monitor_work() FROM PUBLIC,anon,authenticated;
