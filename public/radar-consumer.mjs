// Node 22+ for approved automation. The caller owns the schedule and private directory.
// node radar-consumer.mjs OUTPUT.json [PREVIOUS.json]
// Append only: publish a complete, private file with an atomic hard link on the same volume.
import {readFile,open,link,unlink} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
import {syncRadar,applyChanges} from "./radar-sync.mjs";

export async function publishSnapshot(output,previousPath,options={}){
  const prior=previousPath?JSON.parse(await readFile(previousPath,"utf8")):null;
  if(previousPath && (!prior?.archive || !prior.data)) throw Error("invalid_checkpoint");
  const result=await syncRadar({...options,previous:prior?.archive});
  const data=prior?await applyChanges(prior.data,result.delta):result.data;
  const tmp=output+"."+randomUUID()+".tmp";
  const handle=await open(tmp,"wx",0o600);
  try{
    try{
      await handle.writeFile(JSON.stringify({...result,data}));
      await handle.sync();
    }finally{await handle.close();}
    await link(tmp,output);
  }finally{await unlink(tmp);}
  return {as_of:data.as_of,records:data.records.length,added:result.delta?.added.length??null,
    resolved:result.delta?.resolved.length??null,expired:result.delta?.expired.length??null};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length<3 || process.argv.length>4) throw Error("usage");
    console.log(JSON.stringify(await publishSnapshot(process.argv[2],process.argv[3])));
  }catch(error){
    console.error(error.message==="usage"?"Usage: node radar-consumer.mjs OUTPUT.json [PREVIOUS.json]":
      error.code==="EEXIST"?"Output exists. Choose a new filename.":"Sync stopped. Check the sources, dates, checkpoint and output directory.");
    process.exitCode=1;
  }
}
