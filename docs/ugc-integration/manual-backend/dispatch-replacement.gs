function dispatch_(r, user) {
    const d = r.data || {};
    switch (r.action) {
        case 'getCapabilities': return { version: '4.0', readActions: ['getCapabilities', 'getOverview', 'getCreators', 'getCreator', 'getCollaborations', 'getCollaboration', 'getDeliverables', 'getAssessments', 'getHistory', 'getGuidelines', 'getSettings', 'calculateEligibility'], writeActions: UGC.writes.concat(['setCollaborationProject','setDeliverableContent']), integrationVersion: 'ugc-integration-1', formulaFields: UGC.formulaFields, permissions: rights_(user) };
        case 'getOverview': return getOverview_(user);
        case 'getCreators': return page_(rows_('Creators').map(o => o.data), r);
        case 'getCreator': {
            const creator = requireRecord_('Creators', 'Creator ID', r.creatorId).data;
            return { creator, collaborations: rows_('Collaborations').map(o => o.data).filter(c => c['Creator ID'] === r.creatorId && visibleCollaboration_(c, user)).map(c => staffRecord_(c, user)), assessments: rights_(user).marketing ? rows_('Eligibility Assessments').filter(o => o.data['Creator ID'] === r.creatorId).map(o => o.data) : [] };
        }
        case 'getCollaborations': return page_(rows_('Collaborations').map(o => o.data).filter(c => visibleCollaboration_(c, user)).map(c => staffRecord_(c, user)), r);
        case 'getCollaboration': return getCollaboration_(r.collaborationId, user);
        case 'getDeliverables':
            collaboration_(r.collaborationId, user);
            return page_(rows_('Deliverables').filter(o => o.data['Collaboration ID'] === r.collaborationId).map(o => o.data), r);
        case 'getAssessments': {
            const own = rows_('Collaborations').map(o => o.data).filter(c => visibleCollaboration_(c, user)).map(c => c['Assessment ID']);
            return page_(rows_('Eligibility Assessments').map(o => o.data).filter(a => (!r.creatorId || a['Creator ID'] === r.creatorId) && (rights_(user).marketing || a.Reviewer === user || own.includes(a['Assessment ID']))), r);
        }
        case 'getHistory': return page_(getHistory_(r.recordType, r.recordId, user), r);
        case 'getGuidelines': return { records: guidelines_() };
        case 'getSettings': return { settings: settings_(), guidelines: guidelines_(), reportTtlDays: ttlDays_() };
        case 'calculateEligibility': return calculateEligibility(d);
        case 'setCollaborationProject': return once_(r,user,()=>setCollaborationProject(r.collaborationId,r.projectId,user,r.expectedUpdatedAt));
        case 'setDeliverableContent': return once_(r,user,()=>setDeliverableContent(r.deliverableId,r.contentId,user,r.expectedContentId));
        case 'createCreator': return createCreator(d, user);
        case 'updateCreator': return updateCreator(r.creatorId, d, user, r.expectedUpdatedAt);
        case 'saveAssessment': return saveAssessment(d, user);
        case 'createCollaboration': return createCollaboration(d, user);
        case 'updateCollaboration': return updateCollaboration(r.collaborationId, d, user, r.expectedUpdatedAt);
        case 'rejectCollaboration': return rejectCollaboration(r.collaborationId, r.reason, user, r.expectedUpdatedAt);
        case 'resubmitCollaboration': return resubmitCollaboration(r.collaborationId, user, r.expectedUpdatedAt);
        case 'reviewSponsorship': return reviewSponsorship(r.collaborationId, user, r.expectedUpdatedAt);
        case 'approveCollaboration': return approveCollaboration(r.collaborationId, r.discount, user, r.expectedUpdatedAt);
        case 'confirmCollaboration': return confirmCollaboration(r.collaborationId, r.deliverables, user, r.expectedUpdatedAt);
        case 'updateDeliverable': return updateDeliverable(r.deliverableId, d, user, r.expectedUpdatedAt);
        case 'verifyDeliverable': return verifyDeliverable(r.deliverableId, r.decision, r.notes, user, r.expectedUpdatedAt);
        case 'revokeReportingLink': return revokeReportingLink(r.collaborationId, user, r.expectedUpdatedAt);
        case 'renewReportingLink': return renewReportingLink(r.collaborationId, user, r.expectedUpdatedAt);
        default: throw Error('Unknown API action.');
    }
}
