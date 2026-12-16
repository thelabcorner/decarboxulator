import { createContext, useContext } from 'react';
/** Only the archive preview supplies this context. No calculator state writes. */
export const RecordPreviewContext=createContext<Readonly<Record<string,string>>|null>(null);
export const useRecordPreview=()=>useContext(RecordPreviewContext);
