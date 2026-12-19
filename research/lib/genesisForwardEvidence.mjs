import {createHash} from 'node:crypto';
// 'next' (EXP-011, 18.12): GENESIS NEXT's contender chosen on development; it abstains until EXP-011 names one.
export const strategies=Object.freeze(['genesis','radar','popularity','momentum','random','dna','adaptive','veto','next']);
const day=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function sealForwardEvidence({date,outcomeDate,lists,baseline,sourceCommit,protocolSha}){
 // The outcome day is part of the commitment (integration, 18.12): it must be a later valid day.
 if(!day(date)||!day(outcomeDate)||outcomeDate<=date||!/^[a-f0-9]{40}$/.test(sourceCommit)||!/^[a-f0-9]{64}$/.test(protocolSha)||!lists||!baseline)throw new Error('invalid provenance');
 const selections=strategies.map(strategy=>{
 if(!Object.hasOwn(lists,strategy))throw new Error('missing strategy');
 const ids=lists[strategy];
 if(ids===null){if(!['adaptive','veto','next'].includes(strategy))throw new Error('unexpected abstention');return {strategy,status:'ABSTAIN',picks:[]};}
 if(!Array.isArray(ids)||ids.length>20||new Set(ids).size!==ids.length)throw new Error('invalid list');
 return {strategy,status:'SELECTED',picks:ids.map(id=>{if(typeof id!=='string'||!/^\d{6,20}$/.test(id)||!Object.hasOwn(baseline,id)||!Number.isSafeInteger(baseline[id])||baseline[id]<10)throw new Error('invalid baseline');return {id,orders:baseline[id]};})};
 });
 const body={version:1,date,outcomeDate,sourceCommit,protocolSha,selections};
 return {body,sha:createHash('sha256').update(JSON.stringify(body)).digest('hex'),independentTimestampVerified:false,productionAuthorized:false};
}
export function verifyForwardEvidence(sheet,expectedSha){
 if(!/^[a-f0-9]{64}$/.test(expectedSha)||sheet?.sha!==expectedSha||createHash('sha256').update(JSON.stringify(sheet.body)).digest('hex')!==expectedSha)throw new Error('commitment mismatch');
 return {integrityVerified:true,independentTimestampVerified:false};
}
