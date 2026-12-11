'use client';
import type {ComponentProps} from 'react';
import {Dialog,DialogContent,DialogHeader} from '@/components/ui/dialog';
import './popup-workspace.css';

/** Shared record frame: tasks, content, projects and exhibitions use this shell. */
export default function RecordPopup({onClose,className='',children,...contentProps}:ComponentProps<typeof DialogContent>&{onClose:()=>void}){
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent {...contentProps} className={'studio-popup-ui studio-record-editor '+className}>{children}</DialogContent></Dialog>;
}
export function RecordPopupHeader({className='',...props}:ComponentProps<typeof DialogHeader>){
 return <DialogHeader {...props} className={'studio-entity-header '+className}/>;
}
