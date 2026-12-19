import {replay} from './genesisReplay.mjs';
// Input is an already decrypted, independently verified archive supplied by the caller.
// This module never opens, modifies, or decrypts the archive.
export function rowsFromMemory(byDay) {
  if(!byDay || typeof byDay!=='object'||Array.isArray(byDay)) throw new TypeError('invalid memory');
  const rows=[];
  for(const [day,entry] of Object.entries(byDay)){
    if(!entry || !entry.o || typeof entry.o!=='object'||Array.isArray(entry.o)) continue;
    for(const [id,orders] of Object.entries(entry.o)) rows.push({id,day,orders});
  }
  return rows;
}
export function replayMemory(byDay,plan) {
  return replay(rowsFromMemory(byDay),plan);
}
