// Holds at most one selected file until the next screen consumes it. No disk, URL or network transfer.
let pending:{ticket:string;file:File}|undefined;
export function passGuestCsv(file:File){
 const ticket=crypto.randomUUID();
 pending={ticket,file};
 setTimeout(()=>{if(pending?.ticket===ticket)pending=undefined},10000);
 return ticket;
}
export function takeGuestCsv(ticket:string){
 if(pending?.ticket!==ticket)return;
 const {file}=pending;
 pending=undefined;
 return file;
}
