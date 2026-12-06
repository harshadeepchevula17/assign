import express from "express";
import { z } from "zod";
import crypto from "node:crypto";

const app=express();
app.use(express.json({limit:"20mb"}));
const batches=new Map<string,{batchId:string;chunks:Set<number>;receivedBytes:number;complete:boolean;corrupt:number;hash:string}>();

app.get("/health",(_req,res)=>res.json({status:"ok",service:"scanning"}));

app.post("/batches/:batchId/chunks",(req,res)=>{
  const input=z.object({chunk:z.number().int().nonnegative(),bytes:z.number().int().positive(),sha256:z.string().length(64)}).safeParse(req.body);
  if(!input.success)return res.status(400).json({error:"INVALID_INPUT"});
  let batch=batches.get(req.params.batchId);
  if(!batch){
    batch={batchId:req.params.batchId,chunks:new Set(),receivedBytes:0,complete:false,corrupt:0,hash:input.data.sha256};
    batches.set(req.params.batchId,batch);
  }
  const duplicate=batch.chunks.has(input.data.chunk);
  if(!duplicate){batch.chunks.add(input.data.chunk);batch.receivedBytes+=input.data.bytes;}
  return res.json({batchId:req.params.batchId,duplicate,chunk:input.data.chunk,receivedChunks:[...batch.chunks].sort((a,b)=>a-b)});
});

app.post("/batches/:batchId/complete",(req,res)=>{
  const batch=batches.get(req.params.batchId);
  if(!batch)return res.status(404).json({error:"NOT_FOUND"});
  const input=z.object({chunkCount:z.number().int().positive(),corruptImages:z.number().int().nonnegative().optional()}).safeParse(req.body);
  if(!input.success)return res.status(400).json({error:"INVALID_INPUT"});
  for(let i=0;i<input.data.chunkCount;i++)if(!batch.chunks.has(i))return res.status(409).json({error:"INCOMPLETE_BATCH",missing:[...Array(input.data.chunkCount).keys()].filter(n=>!batch.chunks.has(n))});
  batch.complete=true;
  batch.corrupt=input.data.corruptImages||0;
  return res.json({batchId:batch.batchId,status:"COMPLETE",corruptIsolated:batch.corrupt});
});

app.get("/batches/:batchId",(req,res)=>{
  const batch=batches.get(req.params.batchId);
  if(!batch)return res.status(404).json({error:"NOT_FOUND"});
  return res.json({batchId:batch.batchId,chunks:[...batch.chunks].sort((a,b)=>a-b),receivedBytes:batch.receivedBytes,complete:batch.complete,corrupt:batch.corrupt});
});

app.listen(Number(process.env.PORT||4105),()=>console.log("scanning service listening"));
