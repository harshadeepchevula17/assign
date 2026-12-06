import express from "express";
import { z } from "zod";

const app=express();
app.use(express.json());
let answerKey=new Map<number,{correct:number[];dropped:boolean}> ();
let keyVersion=1;
const marks=new Map<string,{raw:number;normalised:number;keyVersion:number;wrong:number;reason:string[]}>();

for(let q=1;q<=150;q++)answerKey.set(q,{correct:[(q%4)+1],dropped:false});

app.get("/health",(_req,res)=>res.json({status:"ok",service:"scoring",keyVersion}));

app.post("/answer-keys",(req,res)=>{
  const input=z.object({changes:z.array(z.object({question:z.number().int().min(1).max(150),correct:z.array(z.number().int().min(1).max(4)).min(1),dropped:z.boolean().optional()})),normalisation:z.object({overallMean:z.number(),overallStdDev:z.number().positive(),shiftMean:z.number(),shiftStdDev:z.number().positive()}).optional()}).safeParse(req.body);
  if(!input.success)return res.status(400).json({error:"INVALID_INPUT"});
  keyVersion++;
  for(const change of input.data.changes)answerKey.set(change.question,{correct:change.correct,dropped:Boolean(change.dropped)});
  return res.json({keyVersion,changes:input.data.changes});
});

app.post("/sheets/:sheetId/score",(req,res)=>{
  const input=z.object({answers:z.array(z.number().int().min(0).max(4)).length(150),wrongAnswers:z.number().int().nonnegative().optional(),shiftMean:z.number().optional(),shiftStdDev:z.number().positive().optional(),overallMean:z.number().optional(),overallStdDev:z.number().positive().optional()}).safeParse(req.body);
  if(!input.success)return res.status(400).json({error:"INVALID_INPUT"});
  let raw=0,wrong=0,reason:string[]=[];
  for(let i=0;i<150;i++){
    const key=answerKey.get(i+1)!;
    const given=input.data.answers[i];
    if(key.dropped){raw+=1;reason.push(`Q${i+1} dropped: +1`);}
    else if(given===0){continue;}
    else if(key.correct.includes(given)){raw+=1;}
    else{raw-=0.25;wrong++;}
  }
  const shiftMean=input.data.shiftMean??0;
  const shiftStdDev=input.data.shiftStdDev??1;
  const overallMean=input.data.overallMean??0;
  const overallStdDev=input.data.overallStdDev??1;
  const normalised=Number((((raw-shiftMean)/shiftStdDev)*overallStdDev+overallMean).toFixed(2));
  const result={raw,normalised,keyVersion,wrong,reason};
  marks.set(req.params.sheetId,result);
  return res.status(201).json(result);
});

app.get("/sheets/:sheetId/score",(req,res)=>{
  const result=marks.get(req.params.sheetId);
  if(!result)return res.status(404).json({error:"NOT_FOUND"});
  return res.json(result);
});

app.listen(Number(process.env.PORT||4106),()=>console.log("scoring service listening"));
