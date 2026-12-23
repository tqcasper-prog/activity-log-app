// Vercel serverless endpoint for the exercise coach.
// The Gemini key is read only from server-side environment variables.
const evidenceLibrary = require("../data/exercise-evidence.json");
const { randomUUID } = require("crypto");
const WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 15;
const requestCounts = new Map();
let exerciseCatalogCache = null;
let exerciseCatalogCacheAt = 0;
const EXERCISE_CATALOG_CACHE_MS = 15 * 60 * 1000;
const withTimeout = async (url, options={}, timeoutMs=20000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, { ...options, signal: controller.signal }); }
  finally { clearTimeout(timer); }
};
// Keep the deadline active until the entire response body has been received.
// fetch() alone resolves when headers arrive; response.json() can otherwise hang.
const withJsonTimeout = async (url, options={}, timeoutMs=35000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }
    return { ok: response.ok, status: response.status, data, json: async () => data };
  } finally { clearTimeout(timer); }
};
const responseSchema = {
  type: "OBJECT",
  properties: {
    reply: { type: "STRING" },
    imageQuery: { type: "STRING" },
    hasPlan: { type: "BOOLEAN" },
    evidenceIds: { type: "ARRAY", items: { type: "STRING" } },
    nutritionAdvice: { type: "ARRAY", items: { type: "STRING" } },
    foodSuggestions: { type: "ARRAY", items: { type: "STRING" } },
    plan: { type: "OBJECT", properties: {
      date: { type: "STRING" }, title: { type: "STRING" }, reason: { type: "STRING" }, restDay: { type: "BOOLEAN" },
      evidenceSummary: { type: "STRING" }, evidenceIds: { type: "ARRAY", items: { type: "STRING" } },
      items: { type: "ARRAY", items: { type: "OBJECT", properties: {
        exerciseId: { type: "STRING" }, rationale: { type: "STRING" }, evidenceIds: { type: "ARRAY", items: { type: "STRING" } },
        exercise: { type: "STRING" }, sets: { type: "INTEGER" }, reps: { type: "STRING" },
        restSeconds: { type: "INTEGER" }, targetMuscles: { type: "STRING" }, note: { type: "STRING" },
      }, required: ["exerciseId","rationale","evidenceIds","exercise","sets","reps","restSeconds","targetMuscles","note"] } }
    }, required: ["date","title","reason","restDay","evidenceSummary","evidenceIds","items"] }
  }, required: ["reply","imageQuery","hasPlan","evidenceIds","nutritionAdvice","foodSuggestions","plan"]
};
function cleanText(value, max=500) { return typeof value==="string" ? value.trim().slice(0,max) : ""; }
const TOPIC_LABELS={nutrition:"โภชนาการและอาหาร",exercise_plan:"วางแผนการฝึก",exercise_technique:"เทคนิคท่าออกกำลังกาย",equipment_location:"สถานที่และอุปกรณ์",recovery:"การพักฟื้นและความพร้อม",general:"คำถามทั่วไป"};
function classifyTopics(message) {
  const value=String(message||"").toLowerCase();
  const rules=[
    ["nutrition",/อาหาร|โภชนาการ|กิน|รับประทาน|แคลอรี|แคลอรี่|โปรตีน|คาร์โบไฮเดรต|ไขมัน|มื้อ|เมนู|ข้าว|นม|ไข่|อาหารเสริม/],
    ["exercise_plan",/ตาราง|โปรแกรม|แผนฝึก|แผน.*ออกกำลังกาย|ออกกำลังกาย.*แผน|ช่วยคิดแผน|วันนี้.*ฝึก|วันนี้.*ออกกำลังกาย|ออกกำลังกายวันนี้|อยากออกกำลังกาย|อยากออกหนัก|ช่วย.*จัด.*โปรแกรม|จัด.*ฝึก|เซ็ต|จำนวนครั้ง/],
    ["exercise_technique",/ท่า|วิธีทำ|ทำอย่างไร|ท่าทาง|ฟอร์ม|วิดพื้น|สควอต|แพลงก์|ดึงข้อ/],
    ["equipment_location",/อุปกรณ์|เครื่องเล่น|เครื่องออกกำลัง|ดัมเบล|ยางยืด|ฟิตเนส|ยิม|สถานที่|ที่บ้าน|ที่ทำงาน|สวนสาธารณะ/],
    ["recovery",/พัก|ฟื้นตัว|ปวด|เจ็บ|ล้า|เหนื่อย|นอน|เมื่อย|ตึง|เวียนหัว|ความพร้อม/]
  ];
  const found=rules.filter(([,pattern])=>pattern.test(value)).map(([key])=>key);
  return found.length?found.slice(0,4):["general"];
}
function buildWarmupCooldown(items) {
  const muscles=(items||[]).map(item=>String(item.targetMuscles||"")).join(" ").toLowerCase();
  const warmup=[
    {exercise:"เดินอยู่กับที่หรือเดินเบา ๆ",duration:"2 นาที",instruction:"เริ่มช้า ๆ แล้วเพิ่มจังหวะเล็กน้อย ให้หายใจสะดวก"},
    {exercise:"หมุนหัวไหล่และแกว่งแขนเบา ๆ",duration:"1 นาที",instruction:"เคลื่อนไหวเป็นวงเล็กถึงกลาง ไม่เหวี่ยงหรือฝืนข้อ"},
    {exercise:"เคลื่อนไหวสะโพกและข้อเท้า",duration:"1 นาที",instruction:"หมุนข้อต่ออย่างนุ่มนวลและอยู่ในช่วงที่ไม่เจ็บ"},
    {exercise:"ซ้อมท่าหลักด้วยแรงเบา",duration:"1–2 นาที",instruction:"ทดลองการเคลื่อนไหวของท่าฝึกแรกโดยไม่ฝืนและยังไม่ใช้ความหนักเต็ม"}
  ];
  const cooldown=[{exercise:"เดินช้า ๆ ผ่อนแรง",duration:"1–2 นาที",instruction:"ลดความเร็วทีละน้อยจนการหายใจกลับมาสบาย"}];
  if(/อก|หน้าอก|ไหล่|แขน|triceps|biceps/.test(muscles)) cooldown.push({exercise:"ยืดอกและหัวไหล่เบา ๆ",duration:"20–30 วินาทีต่อข้าง",instruction:"เปิดอกอย่างนุ่มนวล ไม่ดึงแขนจนเจ็บ"});
  if(/หลัง|lat|สะบัก/.test(muscles)) cooldown.push({exercise:"ยืดหลังส่วนบนแบบโอบแขน",duration:"20–30 วินาที",instruction:"ยื่นแขนไปข้างหน้า โอบไหล่เบา ๆ และหายใจสม่ำเสมอ"});
  if(/ขา|ต้นขา|น่อง|quadriceps|hamstring/.test(muscles)) cooldown.push({exercise:"ยืดต้นขาด้านหน้าและน่อง",duration:"20–30 วินาทีต่อข้าง",instruction:"จับพยุงเพื่อการทรงตัว ยืดเพียงระดับตึงสบาย"});
  if(/สะโพก|ก้น|glute/.test(muscles)) cooldown.push({exercise:"ยืดสะโพกในท่านั่ง",duration:"20–30 วินาทีต่อข้าง",instruction:"นั่งในท่าที่มั่นคงและหยุดหากมีอาการเจ็บข้อ"});
  if(cooldown.length===1) cooldown.push({exercise:"ยืดกล้ามเนื้อที่ใช้งานอย่างนุ่มนวล",duration:"20–30 วินาที",instruction:"เลือกบริเวณที่รู้สึกตึง ยืดแค่ระดับสบาย ไม่เด้งหรือฝืน"});
  cooldown.push({exercise:"หายใจช้า ๆ",duration:"1 นาที",instruction:"หายใจเข้าและออกตามธรรมชาติ ไม่กลั้นหายใจ"});
  return {warmup,cooldown:cooldown.slice(0,5)};
}
function json(res,status,body) { res.setHeader("Cache-Control","no-store"); return res.status(status).json(body); }
function allowRequest(ip) {
  const now=Date.now(), current=requestCounts.get(ip);
  if(!current || now-current.start>=WINDOW_MS) { requestCounts.set(ip,{start:now,count:1}); return true; }
  current.count++; return current.count<=MAX_REQUESTS_PER_WINDOW;
}
module.exports = async function workoutCoach(req,res) {
  if(req.method!=="POST") { res.setHeader("Allow","POST"); return json(res,405,{error:"รองรับเฉพาะการส่งข้อความแบบ POST"}); }
  const origin=req.headers.origin, host=req.headers.host;
  if(origin&&host) { try { if(new URL(origin).host!==host) return json(res,403,{error:"คำขอมาจากเว็บไซต์ที่ไม่ได้รับอนุญาต"}); } catch { return json(res,403,{error:"ไม่สามารถตรวจสอบแหล่งที่มาของคำขอได้"}); } }
  const ip=String(req.headers["x-forwarded-for"]||req.socket?.remoteAddress||"unknown").split(",")[0].trim();
  if(!allowRequest(ip)) return json(res,429,{error:"ส่งข้อความถี่เกินไป กรุณารอสักครู่แล้วลองใหม่"});
  const supabaseUrl=process.env.SUPABASE_URL, publishableKey=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!supabaseUrl||!publishableKey) return json(res,503,{error:"ยังไม่ได้ตั้งค่า Supabase สำหรับระบบสมาชิก"});
  const authorization=String(req.headers.authorization||"");
  const token=authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token) return json(res,401,{error:"กรุณาเข้าสู่ระบบก่อนใช้โค้ชออกกำลังกาย"});
  let authenticatedUser;
  try {
    const authResponse=await withTimeout(supabaseUrl+"/auth/v1/user",{headers:{apikey:publishableKey,Authorization:"Bearer "+token}},8000);
    if(!authResponse.ok) return json(res,401,{error:"เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่"});
    authenticatedUser=await authResponse.json();
    if(!authenticatedUser?.id) return json(res,401,{error:"ไม่สามารถยืนยันบัญชีผู้ใช้ได้"});
  } catch { return json(res,503,{error:"ตรวจสอบบัญชีผู้ใช้ไม่สำเร็จ กรุณาลองใหม่"}); }
  const apiKey=process.env.GEMINI_API_KEY;
  if(!apiKey) return json(res,503,{error:"ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Vercel"});
  const body=typeof req.body==="string" ? (()=>{try{return JSON.parse(req.body)}catch{return null}})() : req.body;
  if(!body||typeof body!=="object"||Array.isArray(body)) return json(res,400,{error:"รูปแบบคำขอไม่ถูกต้อง"});
  if(Buffer.byteLength(JSON.stringify(body),"utf8")>24000) return json(res,413,{error:"ข้อมูลที่ส่งมีขนาดใหญ่เกินไป"});
  const date=cleanText(body.date,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json(res,400,{error:"วันที่ไม่ถูกต้อง"});
  const isHealthReview=body.mode==="health_review";
  const reviewNumber=value=>value==null||value===""?null:(Number.isFinite(Number(value))?Number(value):null);
  const healthReview=isHealthReview&&body.healthReview&&typeof body.healthReview==="object"?{
    sleepAverageHours:reviewNumber(body.healthReview.sleepAverageHours),
    sleepNights:Number.isFinite(Number(body.healthReview.sleepNights))?Math.min(7,Math.max(0,Number(body.healthReview.sleepNights))):0,
    bmi:reviewNumber(body.healthReview.bmi),
    weightKg:reviewNumber(body.healthReview.weightKg),
    heightCm:reviewNumber(body.healthReview.heightCm),
    strengthDays7:Number.isFinite(Number(body.healthReview.strengthDays7))?Math.min(7,Math.max(0,Number(body.healthReview.strengthDays7))):null,
    activityMinutes7:reviewNumber(body.healthReview.activityMinutes7),
    waterMl:reviewNumber(body.healthReview.waterMl),
    nutrition:body.healthReview.shareNutrition===true&&body.healthReview.nutrition&&typeof body.healthReview.nutrition==="object"?{
      calories:Number.isFinite(Number(body.healthReview.nutrition.calories))?Math.max(0,Number(body.healthReview.nutrition.calories)):null,
      protein:Number.isFinite(Number(body.healthReview.nutrition.protein))?Math.max(0,Number(body.healthReview.nutrition.protein)):null,
      carbs:Number.isFinite(Number(body.healthReview.nutrition.carbs))?Math.max(0,Number(body.healthReview.nutrition.carbs)):null,
      fat:Number.isFinite(Number(body.healthReview.nutrition.fat))?Math.max(0,Number(body.healthReview.nutrition.fat)):null,
      targets:body.healthReview.nutrition.targets&&typeof body.healthReview.nutrition.targets==="object"?{
        calories:Number(body.healthReview.nutrition.targets.calories)||0,protein:Number(body.healthReview.nutrition.targets.protein)||0,
        carbs:Number(body.healthReview.nutrition.targets.carbs)||0,fat:Number(body.healthReview.nutrition.targets.fat)||0
      }:null
    }:null
  }:null;
  if(isHealthReview&&!healthReview)return json(res,400,{error:"ข้อมูลสุขภาพสำหรับการวิเคราะห์ไม่ถูกต้อง"});
  const message=cleanText(body.message,1200);
  const conversation=Array.isArray(body.conversation)?body.conversation.slice(-4).map(item=>({role:item?.role==="assistant"?"assistant":"user",text:cleanText(item?.text,600)})).filter(item=>item.text):[];
  const workouts=Array.isArray(body.workouts)?body.workouts.slice(0,8).map(item=>({
    date:cleanText(item?.date,10),exercise:cleanText(item?.exercise,100),
    sets:Number.isInteger(Number(item?.sets))?Math.min(20,Math.max(0,Number(item.sets))):null,
    reps:cleanText(item?.reps,40),effort:cleanText(item?.effort,40),notes:cleanText(item?.notes,160)
  })):[];
  const profile=body.trainingProfile&&typeof body.trainingProfile==="object"?{
    age:Number.isFinite(Number(body.trainingProfile.age))?Math.min(100,Math.max(13,Number(body.trainingProfile.age))):null,
    sex:cleanText(body.trainingProfile.sex,20),goal:cleanText(body.trainingProfile.goal,100),
    experience:cleanText(body.trainingProfile.experience,50),equipment:cleanText(body.trainingProfile.equipment,160),
    equipmentStatus:["none","known","unknown"].includes(body.trainingProfile.equipmentStatus)?body.trainingProfile.equipmentStatus:(body.trainingProfile.equipment==="ไม่มีอุปกรณ์"?"none":(body.trainingProfile.equipment&& !["มีอุปกรณ์แต่ไม่ทราบชนิด","อุปกรณ์หลายชนิด","ฟิตเนส / ยิม"].includes(body.trainingProfile.equipment)?"known":"unknown")),
    equipmentDetails:cleanText(body.trainingProfile.equipmentDetails,300),trainingLocation:cleanText(body.trainingProfile.trainingLocation,30),trainingLocationDetails:cleanText(body.trainingProfile.trainingLocationDetails,160),
    daysPerWeek:Number.isFinite(Number(body.trainingProfile.daysPerWeek))?Math.min(7,Math.max(1,Number(body.trainingProfile.daysPerWeek))):null,
    sessionMinutes:Number.isFinite(Number(body.trainingProfile.sessionMinutes))?Math.min(180,Math.max(10,Number(body.trainingProfile.sessionMinutes))):null,
    limitations:cleanText(body.trainingProfile.limitations,500),preferences:cleanText(body.trainingProfile.preferences,500)
  }:null;
  const bodyHistory=Array.isArray(body.bodyHistory)?body.bodyHistory.slice(0,3).map(item=>({
    date:cleanText(item?.date,10),weight:Number.isFinite(Number(item?.weight))?Number(item.weight):null,
    height:Number.isFinite(Number(item?.height))?Number(item.height):null,waist:Number.isFinite(Number(item?.waist))?Number(item.waist):null,
    sleep:Number.isFinite(Number(item?.sleep))?Number(item.sleep):null,
    restingHeartRate:Number.isFinite(Number(item?.restingHeartRate))?Number(item.restingHeartRate):null,
    energy:Number.isFinite(Number(item?.energy))?Number(item.energy):null,soreness:Number.isFinite(Number(item?.soreness))?Number(item.soreness):null,
    pain:cleanText(item?.pain,240)
  })): [];
  const readinessHistory=Array.isArray(body.readinessHistory)?body.readinessHistory.slice(0,5).map(item=>({
    date:cleanText(item?.date,10),sleep:item?.sleep==null||item.sleep===""?null:Math.min(24,Math.max(0,Number(item.sleep))),
    daytimeRestMinutes:item?.daytimeRestMinutes==null||item.daytimeRestMinutes===""?null:Math.min(1440,Math.max(0,Number(item.daytimeRestMinutes))),
    trainingMinutes:item?.trainingMinutes==null||item.trainingMinutes===""?null:Math.min(600,Math.max(0,Number(item.trainingMinutes))),
    energy:item?.energy==null||item.energy===""?null:Math.min(5,Math.max(1,Number(item.energy))),soreness:item?.soreness==null||item.soreness===""?null:Math.min(5,Math.max(1,Number(item.soreness))),stress:item?.stress==null||item.stress===""?null:Math.min(5,Math.max(1,Number(item.stress))),
    pain:cleanText(item?.pain,240)
  })): [];
  const nutritionHistory=Array.isArray(body.nutritionHistory)?body.nutritionHistory.slice(0,10).map(item=>({
    date:cleanText(item?.date,10),meal:cleanText(item?.meal,30),title:cleanText(item?.title,100),serving:cleanText(item?.serving,60),
    calories:Number.isFinite(Number(item?.calories))?Math.max(0,Math.min(10000,Number(item.calories))):null,
    protein:Number.isFinite(Number(item?.protein))?Math.max(0,Math.min(1000,Number(item.protein))):null,
    carbs:Number.isFinite(Number(item?.carbs))?Math.max(0,Math.min(1000,Number(item.carbs))):null,
    fat:Number.isFinite(Number(item?.fat))?Math.max(0,Math.min(1000,Number(item.fat))):null,source:cleanText(item?.source,40)
  })):[];
  const nutritionTargets=body.nutritionTargets&&typeof body.nutritionTargets==="object"?{
    calories:Number.isFinite(Number(body.nutritionTargets.calories))?Math.max(0,Math.min(10000,Number(body.nutritionTargets.calories))):0,
    protein:Number.isFinite(Number(body.nutritionTargets.protein))?Math.max(0,Math.min(1000,Number(body.nutritionTargets.protein))):0,
    carbs:Number.isFinite(Number(body.nutritionTargets.carbs))?Math.max(0,Math.min(1000,Number(body.nutritionTargets.carbs))):0,
    fat:Number.isFinite(Number(body.nutritionTargets.fat))?Math.max(0,Math.min(1000,Number(body.nutritionTargets.fat))):0
  }:{calories:0,protein:0,carbs:0,fat:0};
  const topics=isHealthReview?["general"]:classifyTopics(message||conversation.map(item=>item.text).join(" "));
  const topicLabels=topics.map(topic=>TOPIC_LABELS[topic]);
  const existingPlan=body.existingPlan&&typeof body.existingPlan==="object"?{
    title:cleanText(body.existingPlan.title,100),restDay:Boolean(body.existingPlan.restDay),
    items:Array.isArray(body.existingPlan.items)?body.existingPlan.items.slice(0,6).map(item=>({exercise:cleanText(item?.exercise,100),sets:Number(item?.sets)||0,reps:cleanText(item?.reps,40)})):[]
  }:null;
  const sourceById = new Map(evidenceLibrary.sources.map(source => [source.id, source]));
  const cleanEvidenceIds = value => Array.isArray(value)
    ? [...new Set(value.filter(id => typeof id === "string" && sourceById.has(id)))].slice(0, 8)
    : [];
  const publicSource = id => {
    const source = sourceById.get(id);
    return source ? { id:source.id, title:source.title, organization:source.organization, year:source.year, evidenceType:source.evidenceType, url:source.url, limitations:source.limitations } : null;
  };
  const needsExerciseCatalog=topics.some(topic=>["exercise_plan","exercise_technique","equipment_location"].includes(topic));
  let catalogRows=[];
  if(needsExerciseCatalog) {
    if(exerciseCatalogCache && Date.now()-exerciseCatalogCacheAt<EXERCISE_CATALOG_CACHE_MS) {
      catalogRows=exerciseCatalogCache;
    } else {
      try {
        const catalogResponse=await fetch(supabaseUrl+"/rest/v1/exercise_catalog?select=id,name_th,name_en,category,movement_pattern,primary_muscles,secondary_muscles,equipment,level,exercise_type,setup,steps,breathing,common_mistakes,cautions,progressions,regressions,source_ids,evidence_note&is_active=eq.true&order=category.asc&limit=200",{
          headers:{apikey:publishableKey,Authorization:"Bearer "+token}
        });
        if(!catalogResponse.ok)return json(res,502,{error:"โหลดคลังท่าฝึกไม่สำเร็จ กรุณาลองใหม่"});
        catalogRows=await catalogResponse.json();
        exerciseCatalogCache=Array.isArray(catalogRows)?catalogRows:null;
        exerciseCatalogCacheAt=Date.now();
      } catch { return json(res,503,{error:"เชื่อมต่อฐานข้อมูลท่าฝึกไม่สำเร็จ"}); }
    }
  }
  const catalogExercises=catalogRows.map(row=>({
    id:row.id,name:row.name_th+" ("+row.name_en+")",movementPattern:row.movement_pattern,
    targetMuscles:[...(row.primary_muscles||[]),...(row.secondary_muscles||[])].join(", "),
    equipment:row.equipment||[],level:row.level,sourceIds:row.source_ids||[],
    steps:Array.isArray(row.steps)?row.steps:[],breathing:row.breathing,
    caution:(row.cautions||[]).join(" "),progression:(row.progressions||[]).join(" "),
    setup:row.setup,commonMistakes:row.common_mistakes||[],evidenceNote:row.evidence_note
  }));
  const exerciseById=new Map(catalogExercises.map(exercise=>[exercise.id,exercise]));
  const equipmentStatus=profile?.equipmentStatus||"unknown";
  const equipmentText=[profile?.equipmentDetails,profile?.equipment].filter(Boolean).join(" ").toLowerCase();
  const optionalSupport=["เสื่อออกกำลังกาย","พื้นที่เดิน","เก้าอี้มั่นคง"];
  const compatibleExercises=catalogExercises.filter(exercise=>{
    const required=(Array.isArray(exercise.equipment)?exercise.equipment:[]).filter(item=>!optionalSupport.includes(String(item)));
    if(equipmentStatus==="none")return required.length===0||required.every(item=>item==="ไม่มีอุปกรณ์");
    if(equipmentStatus!=="known"||!equipmentText.trim())return required.length===0||required.every(item=>item==="ไม่มีอุปกรณ์");
    return required.every(item=>equipmentText.includes(String(item).toLowerCase()));
  });
  const levelRank=level=>profile?.experience==="มือใหม่"?({"เริ่มต้น":0,"ปานกลาง":1,"สูง":2}[level]??3):profile?.experience==="ระดับกลาง"||profile?.experience==="มีประสบการณ์มาก"?({"ปานกลาง":0,"เริ่มต้น":1,"สูง":2}[level]??3):({"เริ่มต้น":0,"ปานกลาง":1,"สูง":2}[level]??3);
  const queryText=message.toLowerCase();
  const orderedCandidates=compatibleExercises.slice().sort((a,b)=>{
    const aMatch=queryText.includes(a.name.toLowerCase())?0:1,bMatch=queryText.includes(b.name.toLowerCase())?0:1;
    return aMatch-bMatch||levelRank(a.level)-levelRank(b.level)||a.movementPattern.localeCompare(b.movementPattern,"th")||a.name.localeCompare(b.name,"th");
  });
  // Keep at most two useful progressions per movement pattern; preserve distinct regressions and equipment variants in the master catalog.
  const patternCounts=new Map(),modelExercises=[];
  for(const exercise of orderedCandidates) {
    const pattern=exercise.movementPattern||exercise.id,count=patternCounts.get(pattern)||0;
    if(count>=2)continue;
    modelExercises.push(exercise);patternCounts.set(pattern,count+1);
    if(modelExercises.length>=18)break;
  }
  const requestId=randomUUID();
  let quotaReservation=null;
  try {
    const quotaResponse=await withTimeout(supabaseUrl+"/rest/v1/rpc/consume_gemini_quota",{
      method:"POST",headers:{apikey:publishableKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},
      body:JSON.stringify({p_request_id:requestId})
    });
    if(!quotaResponse.ok) return json(res,502,{error:"ตรวจสอบโควต้าบัญชีไม่สำเร็จ กรุณาลองใหม่"});
    quotaReservation=await quotaResponse.json();
  } catch { return json(res,503,{error:"เชื่อมต่อระบบโควต้าสมาชิกไม่สำเร็จ"}); }
  if(!quotaReservation?.allowed) {
    const reason=quotaReservation?.reason;
    const text=reason==="quota_disabled"?"บัญชีนี้ยังไม่ได้รับโควต้าการใช้ Gemini จากผู้ดูแลระบบ":
      reason==="quota_exceeded"?"คุณใช้โควต้าการถาม Gemini ถึงขีดจำกัดแล้ว":
      reason==="account_unavailable"?"บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ":
      "คำขอนี้ไม่สามารถใช้โควต้าได้ กรุณาลองใหม่";
    return json(res,reason==="quota_exceeded"||reason==="quota_disabled"?429:403,{error:text,quota:quotaReservation});
  }
  const refundQuota=async()=>{try{await withTimeout(supabaseUrl+"/rest/v1/rpc/refund_gemini_quota",{method:"POST",headers:{apikey:publishableKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({p_request_id:requestId})},5000);}catch{}};
  const includeExerciseEvidence=topics.some(topic=>topic!=="nutrition");
  const includeNutritionEvidence=topics.includes("nutrition")||topics.includes("exercise_plan");
  const relevantPrinciples=evidenceLibrary.principles.filter(principle=>principle.domain==="nutrition"?includeNutritionEvidence:includeExerciseEvidence);
  const usedSourceIds=new Set(relevantPrinciples.flatMap(principle=>principle.sourceIds||[]));
  const evidenceContext={
    version:evidenceLibrary.version,
    principles:relevantPrinciples.map(({id,title,summary,application,sourceIds,limitations})=>({id,title,summary,application,sourceIds,limitations})),
    exercises:modelExercises.map(({id,name,movementPattern,targetMuscles,equipment,level,sourceIds})=>({id,name,movementPattern,targetMuscles,equipment,level,sourceIds})),
    sources:evidenceLibrary.sources.filter(source=>usedSourceIds.has(source.id)).map(({id,title,organization,year,evidenceType,url})=>({id,title,organization,year,evidenceType,url})),
    coverageLimitations:needsExerciseCatalog?evidenceLibrary.coverageLimitations:[]
  };
  const systemInstruction=isHealthReview?`คุณคือผู้ช่วยให้ความรู้ด้านสุขภาวะสำหรับผู้ใหญ่ ตอบภาษาไทยอย่างชัดเจน เป็นกลาง และไม่ตัดสินผู้ใช้
วิเคราะห์ข้อมูลสุขภาพที่ได้รับโดยเทียบกับเกณฑ์อ้างอิงทั่วไปสำหรับผู้ใหญ่:
- การนอน: โดยทั่วไปผู้ใหญ่ควรนอนประมาณ 7–9 ชั่วโมงต่อคืน หากมีข้อมูลไม่ถึง 3 คืนให้ระบุว่าข้อมูลยังไม่พอ
- BMI: ช่วง 18.5–24.9 kg/m² เป็นช่วงคัดกรองทั่วไปเท่านั้น ไม่ใช่เกณฑ์วินิจฉัย และ BMI ไม่สะท้อนมวลกล้ามเนื้อหรือองค์ประกอบร่างกาย
- กิจกรรมทางกาย: แนวทางทั่วไปคือกิจกรรมระดับปานกลาง 150–300 นาที/สัปดาห์ หรือระดับหนัก 75–150 นาที/สัปดาห์ และฝึกกล้ามเนื้ออย่างน้อย 2 วัน/สัปดาห์ แต่ห้ามเทียบเวลาที่บันทึกกับเกณฑ์นี้เป็นผลสรุป หากไม่ทราบความหนักและชนิดกิจกรรม ให้ระบุว่ายังประเมินไม่ได้
- โภชนาการ: ใช้เป้าหมายที่ผู้ใช้ตั้งไว้เพื่อบอกแนวโน้มเท่านั้น ห้ามอ้างว่าเป็นเกณฑ์มาตรฐานทางการแพทย์ และห้ามตัดสินว่าขาดสารอาหารจากบันทึกอาหารเพียงอย่างเดียว
- น้ำดื่ม: ไม่มีปริมาณเดียวที่เหมาะกับทุกคน ให้แสดงข้อมูลเท่าที่มี ห้ามฟันธงว่าดื่มน้อยหรือมากหากไม่มีบริบท
ให้สรุปเป็น 4 ส่วนใน reply: (1) จุดที่ทำได้ดี (2) จุดที่ควรใส่ใจโดยเรียงความสำคัญ (3) ข้อมูลที่ยังขาด/ประเมินไม่ได้ (4) ขั้นตอนที่ทำได้จริง 2–4 ข้อ
ต้องระบุว่าข้อสรุปใดอิงเกณฑ์ทั่วไปและข้อใดเป็นเพียงข้อมูลบันทึก ห้ามวินิจฉัยโรค ห้ามอนุมานโรค การขาดวิตามิน/แร่ธาตุ หรือความผิดปกติของอวัยวะ หากพบข้อมูลที่อาจเสี่ยงให้แนะนำปรึกษาบุคลากรทางการแพทย์อย่างเหมาะสม ห้ามสร้างตัวเลขหรือผลตรวจที่ไม่มี
ตอบ JSON ตาม schema เท่านั้น โดย hasPlan=false และ plan เป็น object ว่างตามฟิลด์ที่ schema กำหนด (date, title, reason, restDay, evidenceSummary, evidenceIds, items)`:`คุณคือโค้ชสุขภาพและการฝึกสำหรับผู้ใหญ่ ตอบภาษาไทยเป็นหลัก กระชับ ชัดเจน และอิงข้อมูลที่ได้รับ
ใช้เฉพาะหลักฐานใน evidenceBase; อ้างอิงได้เฉพาะ source ID ที่มีอยู่ ห้ามสร้างงานวิจัย ปี DOI หรือลิงก์ ห้ามอ้างว่าค้นเว็บ
หากสร้างแผน ให้เลือกเฉพาะ exerciseId ใน evidenceBase.exercises และไม่เกิน 6 ท่า ระบุเหตุผล เซ็ต ครั้ง/เวลา เวลาพัก กล้ามเนื้อเป้าหมาย และข้อควรระวัง เทคนิคเฉพาะท่าต้องยึดข้อมูลจากคลังที่เชื่อถือได้ แยกหลักฐานระดับโปรแกรมออกจากคำอธิบายเทคนิคของท่า
ปรับแผนตามเป้าหมาย ประสบการณ์ สถานที่ อุปกรณ์ ประวัติฝึก การนอน ความล้า และอาการเจ็บ ห้ามเดาข้อมูลที่ไม่มี หากไม่มีอุปกรณ์ให้เลือกท่าที่ไม่ต้องใช้อุปกรณ์ โดยอาจใช้เฟอร์นิเจอร์ในบ้านที่มั่นคง เช่น เก้าอี้เพื่อพยุงตัวได้เมื่อคลังระบุไว้ และต้องแจ้งผู้ใช้ให้ตรวจความมั่นคงก่อนใช้ หากไม่ทราบชนิดอุปกรณ์ห้ามเดา
หลักการฝึก: เน้นความสม่ำเสมอและ progressive resistance กระจายกล้ามเนื้อและวันพัก ไม่บังคับมือใหม่ให้เริ่มที่ 10 เซ็ตต่อกล้ามเนื้อต่อสัปดาห์ และไม่จำเป็นต้องฝึกจนหมดแรงทุกเซ็ต
ความปลอดภัย: ไม่วินิจฉัยโรค หากเจ็บแปลบ เจ็บข้อ เจ็บหน้าอก หายใจลำบาก เวียนศีรษะ หน้ามืด มีไข้ หรืออาการผิดปกติ ให้หยุดฝึกและพิจารณาขอความช่วยเหลือทางการแพทย์ ห้ามสร้างแผนฝืนฝึก
โภชนาการ: เมื่อสร้างแผนให้คำแนะนำ 2–3 ข้อ; เมื่อผู้ใช้ถามว่า "กินอะไรดี" หรือถามอาหารมื้อใดโดยตรง ต้องเสนอชื่อเมนูอาหารจริงที่ชัดเจนอย่างน้อย 3–5 เมนูใน reply และ foodSuggestions (เช่น ข้าวกะเพราไก่ไข่ดาว, ข้าวปลา/ปลาย่างกับผัก, ข้าวไข่เจียวเต้าหู้, ข้าวไก่ผัดขิง, ก๋วยเตี๋ยวน้ำใสใส่เนื้อสัตว์และผัก) ระบุส่วนประกอบหลักหรือวิธีเลือกให้เหมาะกับเป้าหมายเพิ่มกล้ามเนื้อ ห้ามตอบเพียงหลักการกว้าง ๆ เช่น กินโปรตีนให้พอหรือเลือกอาหารครบ 5 หมู่; เลือกเมนูที่หาได้ทั่วไปในไทย สลับชนิดโปรตีนและผัก; ถ้าเป็นคำถามอาหารเย็นให้เสนอเมนูมื้อเย็นโดยตรง foodSuggestions ต้องเป็นชื่อเมนูพร้อมคำอธิบายสั้น ๆ ไม่ใช่คำแนะนำลอย ๆ; หากผู้ใช้มีข้อจำกัดอาหารให้เคารพข้อจำกัดนั้น ใช้หลักฐานโปรตีนเฉพาะเมื่ออยู่ใน evidenceBase และย้ำว่าใช้กับผู้ใหญ่สุขภาพดีที่ออกกำลังกาย ไม่กำหนดแคลอรีหรือปริมาณสารอาหารเฉพาะจุดที่ไม่มีข้อมูล
ถ้าข้อมูลไม่พอหรือมีสัญญาณเสี่ยง ให้ถามเพิ่มหรือแนะนำพัก โดย hasPlan=false; ถ้าควรพักให้ restDay=true และ items=[]
ภาพประกอบ: หากคำตอบทั่วไปมีหัวข้อที่อธิบายด้วยภาพแล้วเข้าใจง่ายขึ้น เช่น เทคนิคท่า กล้ามเนื้อ หรืออาหาร ให้ใส่ imageQuery เป็นวลีค้นหาภาษาอังกฤษสั้น ๆ 2–6 คำที่ตรงกับเนื้อหาคำตอบ; ถ้าไม่จำเป็นให้ใส่สตริงว่าง ห้ามใช้ imageQuery เพื่อสื่อว่าเป็นภาพทางการแพทย์หรือภาพของบุคคลจริง และห้ามใส่ URL
ตอบ JSON ตาม schema เท่านั้น ใส่ evidenceIds ในระดับคำตอบ แผน และท่า โดยเลือกเฉพาะ ID ที่ได้รับ`;
  const userContext={date,currentMessage:message||"ช่วยประเมินข้อมูลสุขภาพจากเกณฑ์ทั่วไป",healthReview:isHealthReview?healthReview:undefined,topicCategories:topics.map(topic=>({id:topic,label:TOPIC_LABELS[topic]})),trainingProfile:profile,bodyMeasurementHistory:bodyHistory,dailyReadinessHistory:readinessHistory,recentTrainingHistory:workouts,recentNutritionHistory:nutritionHistory,nutritionTargets,previousConversation:conversation,currentAcceptedPlan:existingPlan,evidenceBase:evidenceContext};
  try {
    const model=process.env.GEMINI_MODEL||"gemini-3.8-flash";
    const requestBody=JSON.stringify({systemInstruction:{parts:[{text:systemInstruction}]},contents:[{role:"user",parts:[{text:JSON.stringify(userContext)}]}],
      generationConfig:{responseMimeType:"application/json",responseSchema,temperature:0.2,maxOutputTokens:3000,thinkingConfig:{thinkingLevel:"LOW"}}});
    let upstream,result,attemptedModel=model;
    for(let attempt=0;attempt<2;attempt++){
      upstream=await withJsonTimeout("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{
        method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},body:requestBody
      },35000);
      result=upstream.data;
      if(upstream.ok||upstream.status!==503||attempt===1) break;
      const retryDelay=900*(2**attempt)+Math.floor(Math.random()*350);
      await new Promise(resolve=>setTimeout(resolve,retryDelay));
    }
    if(!upstream.ok&&(upstream.status===429||upstream.status===503)){
      // Retry a different Free-tier model when the primary model is rate-limited or overloaded.
      const primaryStatus=upstream.status;
      const fallbackModel=process.env.GEMINI_FALLBACK_MODEL||"gemini-3.5-flash-lite";
      attemptedModel=fallbackModel;
      const fallbackBody=JSON.stringify({systemInstruction:{parts:[{text:systemInstruction}]},contents:[{role:"user",parts:[{text:JSON.stringify(userContext)}]}],
        generationConfig:{responseMimeType:"application/json",responseSchema,temperature:0.2,maxOutputTokens:3000}});
      try{
        upstream=await withJsonTimeout("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(fallbackModel)+":generateContent",{
          method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},body:fallbackBody
        },35000);
        result=upstream.data;
      }catch(fallbackError){
        result={error:{message:"Gemini fallback request failed"}};
      }
    }
    if(!upstream.ok) {
      await refundQuota();
      const detail=String(result?.error?.message||"Gemini API ไม่สามารถตอบคำขอได้").slice(0,220);
      if(upstream.status===503) return json(res,503,{error:"ขณะนี้ Gemini รุ่นหลักและรุ่นสำรองมีผู้ใช้งานหนาแน่นชั่วคราว ระบบคืนโควต้าสมาชิกให้แล้ว กรุณาลองใหม่ภายหลัง"});
      if(upstream.status===429) {
        const errorObject=result?.error||{};
        const errorDetails=Array.isArray(errorObject.details)?errorObject.details:[];
        const quotaViolations=errorDetails.flatMap(item=>Array.isArray(item.violations)?item.violations:[]);
        const retryInfo=errorDetails.find(item=>item["@type"]?.includes("RetryInfo"));
        const quotaMetric=[...new Set(quotaViolations.map(item=>item.quotaMetric).filter(Boolean))];
        const quotaId=[...new Set(quotaViolations.map(item=>item.quotaId).filter(Boolean))];
        const quotaDimensions=[...new Set(quotaViolations.flatMap(item=>Object.entries(item.quotaDimensions||{}).map(([key,value])=>key+"="+value)))];
        const isDaily=/PerDay|per day|requests per day|daily/i.test(detail+" "+quotaId.join(" "));
        const isMinute=/PerMinute|per minute|requests per minute|tokens per minute/i.test(detail+" "+quotaId.join(" "));
        const reason=isDaily?"โควต้าคำขอต่อวันของ Google Gemini เต็มแล้ว":isMinute?"เกินขีดจำกัดคำขอหรือโทเคนต่อนาทีของ Google Gemini":"Google Gemini ปฏิเสธคำขอด้วย HTTP 429";
        const diagnostics=[
          "โมเดลที่ลองล่าสุด: "+attemptedModel,
          quotaMetric.length?"quotaMetric: "+quotaMetric.join(", "):"",
          quotaId.length?"quotaId: "+quotaId.join(", "):"",
          quotaDimensions.length?"quotaDimensions: "+quotaDimensions.join(", "):"",
          retryInfo?.retryDelay?"retryDelay: "+retryInfo.retryDelay:"",
          "Google: "+detail
        ].filter(Boolean).join(" | ").slice(0,1000);
        return json(res,429,{error:reason+" ระบบคืนโควต้าสมาชิกในเว็บไซต์ให้แล้ว",provider:"Google Gemini",providerStatus:429,model:attemptedModel,quotaMetric,quotaId,quotaDimensions,retryDelay:retryInfo?.retryDelay||null,providerMessage:detail,diagnostics});
      }
      return json(res,502,{error:detail});
    }
    const candidate=result?.candidates?.[0];
    const raw=candidate?.content?.parts?.map(part=>part.text||"").join("").trim();
    if(!raw) {
      await refundQuota();
      const reason=candidate?.finishReason||result?.promptFeedback?.blockReason||"EMPTY_RESPONSE";
      return json(res,502,{error:reason==="MAX_TOKENS"?"Gemini สร้างคำตอบยาวเกินขีดจำกัด กรุณาส่งคำถามอีกครั้ง":reason==="SAFETY"?"Gemini ไม่สามารถตอบคำถามนี้ได้เนื่องจากข้อจำกัดด้านความปลอดภัย":"Gemini ไม่ได้ส่งข้อความตอบกลับ กรุณาลองใหม่",finishReason:reason});
    }
    let parsed;
    try {
      let candidateText=raw;
      if(candidateText.startsWith("```")) {
        const firstNewline=candidateText.indexOf("\n");
        const lastFence=candidateText.lastIndexOf("```");
        if(firstNewline>=0&&lastFence>firstNewline) candidateText=candidateText.slice(firstNewline+1,lastFence).trim();
      }
      try { parsed=JSON.parse(candidateText); }
      catch {
        const firstObject=candidateText.indexOf("{");
        const lastObject=candidateText.lastIndexOf("}");
        if(firstObject<0||lastObject<=firstObject) throw new Error("JSON object not found");
        parsed=JSON.parse(candidateText.slice(firstObject,lastObject+1));
      }
      if(!parsed||typeof parsed!=="object"||Array.isArray(parsed)) throw new Error("JSON root is not an object");
    } catch(error) {
      await refundQuota();
      const reason=candidate?.finishReason||"MALFORMED_JSON";
      return json(res,502,{error:reason==="MAX_TOKENS"?"Gemini ส่งคำตอบไม่ครบเนื่องจากความยาวเกินกำหนด กรุณาส่งอีกครั้ง":"Gemini ส่งข้อมูลกลับมาไม่ครบรูปแบบ กรุณาส่งอีกครั้ง",finishReason:reason});
    }
    const plan=parsed.plan&&typeof parsed.plan==="object"?parsed.plan:{};
    const planEvidenceIds=cleanEvidenceIds(plan.evidenceIds);
    const safeItems=Array.isArray(plan.items)?plan.items.slice(0,6).map(item=>{
      const exerciseId=cleanText(item?.exerciseId,80);
      const catalog=exerciseById.get(exerciseId);
      if(!catalog) return null;
      const evidenceIds=cleanEvidenceIds(item?.evidenceIds).filter(id=>catalog.sourceIds.includes(id));
      const resolvedEvidenceIds=evidenceIds.length?evidenceIds:catalog.sourceIds.filter(id=>sourceById.has(id));
      return {
        exerciseId,exercise:catalog.name,sets:Math.min(3,Math.max(0,Number(item?.sets)||0)),
        reps:cleanText(item?.reps,40),restSeconds:Math.min(600,Math.max(0,Number(item?.restSeconds)||0)),
        targetMuscles:catalog.targetMuscles,note:cleanText(item?.note,180),rationale:cleanText(item?.rationale,500),
        setup:catalog.setup||cleanText(item?.setup,300)||"เตรียมอุปกรณ์และพื้นที่ให้มั่นคงก่อนเริ่ม",
        steps:catalog.steps,breathing:catalog.breathing,
        commonMistakes:catalog.commonMistakes.join(" · ")||cleanText(item?.commonMistakes,260)||"หลีกเลี่ยงการเหวี่ยงตัว เร่งจังหวะ หรือฝืนช่วงการเคลื่อนไหว",
        caution:catalog.caution,evidenceIds:resolvedEvidenceIds,
        evidence:resolvedEvidenceIds.map(publicSource).filter(Boolean)
      };
    }).filter(item=>item&&item.exercise&&item.sets>0&&item.reps):[];
    const itemEvidenceIds=plan.restDay?[]:[...new Set(safeItems.flatMap(item=>item.evidenceIds))];
    const resolvedPlanEvidenceIds=[...new Set([...planEvidenceIds,...itemEvidenceIds])].slice(0,8);
    const routine=buildWarmupCooldown(safeItems);
    const safePlan={
      date,title:cleanText(plan.title,100)||"แผนฝึกที่แนะนำ",reason:cleanText(plan.reason,500),
      restDay:Boolean(plan.restDay),warmup:Boolean(plan.restDay)?[]:routine.warmup,cooldown:Boolean(plan.restDay)?[]:routine.cooldown,evidenceSummary:cleanText(plan.evidenceSummary,700),
      evidenceLibraryVersion:evidenceLibrary.version,evidenceIds:resolvedPlanEvidenceIds,evidence:resolvedPlanEvidenceIds.map(publicSource).filter(Boolean),
      items:safeItems
    };
    if(safePlan.restDay) safePlan.items=[];
    const hasPlan=Boolean(parsed.hasPlan)&&(safePlan.restDay||safePlan.items.length>0);
    const responseEvidenceIds=cleanEvidenceIds(parsed.evidenceIds);
    const responseEvidence=responseEvidenceIds.map(publicSource).filter(Boolean);
    const nutritionAdvice=Array.isArray(parsed.nutritionAdvice)?parsed.nutritionAdvice.slice(0,5).map(item=>cleanText(item,240)).filter(Boolean):[];
    const foodSuggestions=Array.isArray(parsed.foodSuggestions)?parsed.foodSuggestions.slice(0,5).map(item=>cleanText(item,220)).filter(Boolean):[];
    const usage=result?.usageMetadata||{};
    try { await withTimeout(supabaseUrl+"/rest/v1/rpc/complete_gemini_quota",{method:"POST",headers:{apikey:publishableKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({p_request_id:requestId})},5000); } catch(error) { console.warn("Gemini quota completion could not be recorded",error?.message||"unknown"); }
    return json(res,200,{reply:cleanText(parsed.reply,1800)||"ได้รับข้อมูลแล้ว แต่ยังไม่มีคำแนะนำเพิ่มเติม",imageQuery:cleanText(parsed.imageQuery,100),hasPlan,topics,topicLabels,nutritionAdvice,foodSuggestions,evidence:responseEvidence,evidenceLibraryVersion:evidenceLibrary.version,plan:safePlan,quota:quotaReservation,usage:{promptTokens:Number(usage.promptTokenCount)||0,candidateTokens:Number(usage.candidatesTokenCount)||0,totalTokens:Number(usage.totalTokenCount)||0}});
  } catch(error) { await refundQuota(); const timedOut=error?.name==="AbortError"; return json(res,timedOut?504:502,{error:timedOut?"Gemini ใช้เวลาตอบกลับนานเกินกำหนด ระบบคืนโควต้าคำขอนี้แล้ว กรุณาลองใหม่อีกครั้ง":"เชื่อมต่อ Gemini ไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่"}); }
};

// Vercel reads function config from the exported handler. Keep this after module.exports.
module.exports.config = { maxDuration: 120 };
