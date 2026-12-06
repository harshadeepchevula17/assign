import express from"express";import{z}from"zod";import crypto from"node:crypto";
const app=express();app.use(express.json());
const deliveries=new Map<string,{id:string;departmentId:string;candidateId:string;revision:number;status:"DELIVERED"|"PENDING";signature:string}>();
app.get("/health",(_req,res)=>res.json({status:"ok",service:"department"}));
app.post("/departments/:departmentId/selections",(req,res)=>{const input=z.object({candidateId:z.string().uuid(),revision:z.number().int().positive(),offline:z.boolean().optional()}).safeParse(req.body);if(!input.success)return res.status(400).json({error:"INVALID_INPUT"});const id=crypto.randomUUID();const row={id,departmentId:req.params.departmentId,candidateId:input.data.candidateId,revision:input.data.revision,status:(input.data.offline?"PENDING":"DELIVERED") as "PENDING"|"DELIVERED",signature:crypto.createHmac("sha256","local-demo-secret").update(`${req.params.departmentId}:${input.data.candidateId}:${input.data.revision}`).digest("hex")};deliveries.set(id,row);return res.status(201).json(row);});
app.post("/departments/:departmentId/reconcile",(req,res)=>{let changed=0;for(const row of deliveries.values())if(row.departmentId===req.params.departmentId&&row.status==="PENDING"){row.status="DELIVERED";changed++;}return res.json({changed,status:"DELIVERED"});});
app.get("/departments/:departmentId/deliveries",(req,res)=>res.json([...deliveries.values()].filter(row=>row.departmentId===req.params.departmentId)));
app.listen(Number(process.env.PORT||4110),()=>console.log("department service listening"));
