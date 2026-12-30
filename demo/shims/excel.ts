import { readSheet as read } from 'read-excel-file/universal-single-thread';
export const readSheet = (data: Uint8Array<ArrayBuffer>) => read(new Blob([data]));
