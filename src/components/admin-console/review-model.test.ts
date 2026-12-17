// @vitest-environment node
import {describe,it,expect} from "vitest";
import {parseReviewPage,canRequestSupplement,supplementCommand,isMatchingReceipt,type ReviewRow} from "./review-model";
const id="11111111-1111-4111-8111-111111111111",operationId="22222222-2222-4222-8222-222222222222";
const row={id,title:"fixture",revision:"2",attachmentCount:1,kind:"selected",state:"SUBMITTED",cooperationConfirmed:false,createdAt:"2026-12-05T00:00:00Z"} as const satisfies ReviewRow;
describe("formal review UI contracts",()=>{
 it("accepts real empty results but rejects malformed or cross-domain data",()=>{
  expect(parseReviewPage("supply",{mode:"read-only",items:[],total:0,nextCursor:null})).not.toBeNull();
  expect(parseReviewPage("supply",{mode:"read-only",items:[row],total:1,nextCursor:null})).not.toBeNull();
  expect(parseReviewPage("ecology",{mode:"read-only",items:[row],total:1,nextCursor:null})).toBeNull();
  expect(parseReviewPage("supply",{items:[]})).toBeNull();
 });
 it("exposes only supplement action for eligible selected applications",()=>{
  expect(canRequestSupplement("supply",row)).toBe(true);
  expect(canRequestSupplement("publication",row)).toBe(false);
  expect(canRequestSupplement("supply",{...row,state:"APPROVED"})).toBe(false);
  expect(canRequestSupplement("supply",{...row,kind:"connection"})).toBe(false);
  expect(canRequestSupplement("supply",{...row,revision:"9007199254740993"})).toBe(false);
 });
 it("requires a reason and preserves exact expected version",()=>{
  expect(supplementCommand("supply",row,"  ")).toBeNull();
  expect(supplementCommand("supply",row,"x".repeat(2001))).toBeNull();
  expect(supplementCommand("supply",row," 补充资料 ")).toEqual({action:"request_supplement",id,expectedRevision:2,note:"补充资料"});
 });
 it("accepts only matching newer receipts",()=>{
  expect(isMatchingReceipt(row,{recordId:id,revision:"3",operationId,replayed:false})).not.toBeNull();
  expect(isMatchingReceipt(row,{recordId:operationId,revision:"3",operationId,replayed:false})).toBeNull();
  expect(isMatchingReceipt(row,{recordId:id,revision:"2",operationId,replayed:false})).toBeNull();
  expect(isMatchingReceipt(row,{success:true})).toBeNull();
 });
});

import {availableReviewActions,formalCommand,matchFormalReceipt} from "./review-model";
const verified=(state:string,kind="selected")=>({mode:"supply" as const,recordId:id,revision:"2",state,fileIds:[operationId],details:{kind,cooperationConfirmed:true,product:{},supply:{}}});
describe("verified formal actions",()=>{
 it("requires exact detail and respects original evaluation state machine",()=>{
  expect(availableReviewActions("supply",row,null)).toEqual([]);
  expect(availableReviewActions("supply",row,verified("SUBMITTED"))).toEqual(["evaluate"]);
  expect(availableReviewActions("supply",{...row,state:"EVALUATING"},verified("EVALUATING"))).toEqual(["request_supplement","approve","reject"]);
  expect(availableReviewActions("supply",{...row,state:"EVALUATING",kind:"connection"},verified("EVALUATING","connection"))).toEqual(["confirm_plan","close"]);
 });
 it("requires cooperation and explicit confirmation",()=>{
  expect(formalCommand("supply",row,"approve","yes",true,false)).toBeNull();
  expect(formalCommand("supply",row,"approve","yes",false,true)).toBeNull();
  expect(formalCommand("supply",row,"approve","yes",true,true)).toMatchObject({action:"approve",cooperationConfirmed:true,expectedRevision:2});
 });
 it("publishes only with exact complete inactive release history",()=>{
  const d={...verified("APPROVED"),mode:"publication" as const},r={...row,state:"APPROVED" as const},p={recordId:id,revision:"2",nextCursor:null,total:0,items:[]};
  expect(availableReviewActions("publication",r,d,p)).toEqual(["publish"]);
  expect(availableReviewActions("publication",r,d,{...p,total:1,items:[{active:true}]})).toEqual([]);
  expect(availableReviewActions("publication",r,d,{...p,nextCursor:operationId})).toEqual([]);
 });
 it("validates independent ecology and publication receipts",()=>{
  expect(matchFormalReceipt("ecology",row,"approve",{recordId:id,revision:"3",state:"REJECTED"})).toBeNull();
  expect(matchFormalReceipt("ecology",row,"approve",{recordId:id,revision:"3",state:"APPROVED"})).not.toBeNull();
  expect(matchFormalReceipt("publication",row,"publish",{recordId:id,revision:"3",operationId,replayed:false,releaseId:null})).toBeNull();
 });
});
