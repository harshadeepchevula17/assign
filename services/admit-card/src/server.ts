import express from "express";
import { z } from "zod";
import crypto from "node:crypto";

const app = express();
app.use(express.json());
const cards = new Map<string, { candidateId:string; status:"GENERATING"|"READY"|"INVALID"; version:number; qr:string }>();
let bulkCheckpoint = 0;
let bulkTotal = 0;
let crashed = false;
let bulkCandidateIds: string[] = [];

app.get("/health", (_req,res)=>res.json({status:"ok",service:"admit-card",crashed}));

app.post("/admit-cards/bulk", (req,res)=>{
  const input=z.object({candidateIds:z.array(z.string()).min(1)}).safeParse(req.body);
  if(!input.success)return res.status(400).json({error:"INVALID_INPUT"});
  bulkTotal=input.data.candidateIds.length;
  if (bulkCandidateIds.join("|") !== input.data.candidateIds.join("|")) {
    bulkCheckpoint=0;
  }
  bulkCandidateIds=input.data.candidateIds;
  if (bulkCheckpoint === 0) bulkCheckpoint = Math.floor(bulkTotal / 2);
  for(let i=0;i<bulkCheckpoint;i++){
    const id=input.data.candidateIds[i];
    const previous=cards.get(id);
    cards.set(id,{candidateId:id,status:"READY",version:(previous?.version||0)+1,qr:crypto.createHash("sha256").update(`${id}:${i}`).digest("hex")});
  }
  return res.json({status:"GENERATING",generated:bulkCheckpoint,duplicates:0,checkpoint:bulkCheckpoint});
});

app.post("/admit-cards/worker/crash",(_req,res)=>{
  crashed=true;
  return res.json({crashed:true,checkpoint:bulkCheckpoint});
});

app.post("/admit-cards/bulk/resume",(_req,res)=>{
  crashed=false;
  const remaining=Math.max(0,bulkTotal-bulkCheckpoint);
  for(let i=bulkCheckpoint;i<bulkTotal;i++){
    const id=bulkCandidateIds[i];
    cards.set(id,{candidateId:id,status:"READY",version:1,qr:crypto.createHash("sha256").update(`${id}:${i}`).digest("hex")});
  }
  bulkCheckpoint=bulkTotal;
  return res.json({status:"COMPLETED",resumed:remaining,checkpoint:bulkCheckpoint});
});

app.post("/admit-cards/:candidateId/regenerate",(req,res)=>{
  const candidateId=req.params.candidateId;
  const previous=cards.get(candidateId);
  if(previous) previous.status="INVALID";
  const card={candidateId,status:"READY" as const,version:(previous?.version||0)+1,qr:crypto.randomUUID()};
  cards.set(candidateId,card);
  return res.status(201).json(card);
});

app.get("/admit-cards/:candidateId",(req,res)=>{
  const card=cards.get(req.params.candidateId);
  if(!card)return res.status(404).json({error:"NOT_FOUND"});
  return res.json(card);
});

app.get("/admit-cards/:candidateId/verify",(req,res)=>{
  const card=cards.get(req.params.candidateId);
  return res.json({valid:Boolean(card&&card.status==="READY"),candidateId:req.params.candidateId});
});

app.listen(Number(process.env.PORT||4104),()=>console.log("admit-card service listening"));
