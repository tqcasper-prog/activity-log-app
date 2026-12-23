(() => {
  'use strict';
  const D = window.LHPDomain;
  const H = window.LHPHealth;
  const KEY = 'lhp_v2';

  const COACH_QUOTA_KEY = 'lhp_gemini_free_usage_v1';
  const FREE_REFERENCE_RPD = 500;
  function pacificDay(date=new Date()) {
    return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
  }
  function quotaResetLabel() {
    const now=new Date(), day=pacificDay(now);
    let next=new Date(now.getTime()+60*60*1000);
    while(pacificDay(next)===day) next=new Date(next.getTime()+60*60*1000);
    return next.toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'});
  }
  function coachUsage() {
    try { const saved=JSON.parse(localStorage.getItem(COACH_QUOTA_KEY)||'null'); if(saved&&saved.day===pacificDay()&&Number.isFinite(saved.count)) return saved; } catch {}
    return {day:pacificDay(),count:0};
  }
  function recordCoachRequest() {}
  function coachQuotaMarkup() {
    return '<div class="gemini-quota"><div class="quota-heading"><b>โควต้า Gemini ของบัญชีนี้</b><span>ตรวจสอบจากฐานข้อมูลทุกครั้ง</span></div><small>ระบบจะหักโควต้าตามที่ผู้ดูแลระบบกำหนด และคืนโควต้าอัตโนมัติเมื่อ Gemini ตอบกลับไม่สำเร็จ</small><small class="quota-safety">ไม่มีการสลับไปใช้แพ็กเกจเสียเงินอัตโนมัติ หากโควต้าหมด ระบบจะแจ้งให้ทราบ</small></div>';
  }
  function renderCoachQuotaOnly(){const node=$('.gemini-quota');if(node)node.outerHTML=coachQuotaMarkup();}

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const today = () => D.localDate();
  const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const fmtDate = value => value ? new Intl.DateTimeFormat('th-TH',{dateStyle:'medium'}).format(D.parseDate(value)) : '—';
  const fmtHours = mins => (Number(mins || 0) / 60).toLocaleString('th-TH',{maximumFractionDigits:1}) + ' ชม.';
  const defaultData = () => ({
    version: 2, activities: [], timeLogs: [], meals: [], workouts: [], measurements: [], coachMessages: [], workoutPlans: [], readinessLogs: [],
    trainingProfile: { age: 22, sex: '', goal: 'เพิ่มกล้ามเนื้อและสร้างรูปร่าง', experience: 'มือใหม่', equipment: 'ไม่มีอุปกรณ์', equipmentStatus: 'none', equipmentDetails: '', trainingLocation: 'home', trainingLocationDetails: '', shareNutritionWithGemini: false, daysPerWeek: 3, sessionMinutes: 40, limitations: '', preferences: '', shareWithGemini: true },
    targets: { calories: 0, protein: 0, carbs: 0, fat: 0 },
    preferences: { timezone: 'Asia/Bangkok', weekStartsOn: 1, units: 'metric', theme: 'system', fontScale: 'normal', contentWidth: 'standard', density: 'comfortable', reduceMotion: false }
  });
  function normalizeData(saved) {
    return saved && saved.version === 2 ? { ...defaultData(), ...saved, preferences: { ...defaultData().preferences, ...(saved.preferences||{}) }, targets: { ...defaultData().targets, ...(saved.targets||{}) }, trainingProfile: { ...defaultData().trainingProfile, ...(saved.trainingProfile||{}) } } : defaultData();
  }
  let data = defaultData();
  let page = 'overview';
  let selectedDate = today();
  let reportPeriod = 'week';
  let editingActivity = null;
  let editingTimeLog = null;
  let editingMeal = null;
  let editingMeasurement = null;
  let editingReadiness = null;
  let selectedHealthArea = 'head';
  let healthBodySide = 'front';
  let healthAiInsight = '';
  let healthAiError = '';
  let healthAiLoading = false;
  let healthAiDate = '';
  let notice = '';
  const legacyCount = ['lhp_activities','lhp_logs','lhp_foods','lhp_body'].reduce((count,key) => {
    try { const value = JSON.parse(localStorage.getItem(key)); return count + (Array.isArray(value) ? value.length : value && typeof value === 'object' ? 1 : 0); } catch { return count; }
  },0);
  let saveQueue = Promise.resolve();
  let lastSavedData = null;
  let saveRevision = 0;
  const cloneData = value => JSON.parse(JSON.stringify(value));
  function save(message = 'บันทึกข้อมูลแล้ว') {
    const snapshot = cloneData(data);
    const revision = ++saveRevision;
    notice = 'กำลังบันทึกข้อมูล…';
    render();
    saveQueue = saveQueue.catch(() => {}).then(() => window.LHPAuth.saveData(snapshot)).then(result => {
      lastSavedData = cloneData(snapshot);
      notice = result && result.fallback ? message + ' (โหมดสำรองของเบราว์เซอร์)' : message + (result?.verified ? ' · ยืนยันบนคลาวด์แล้ว' : '');
      render();
      return true;
    }).catch(error => {
      console.error('บันทึกข้อมูลไม่สำเร็จ', error);
      if (revision === saveRevision && lastSavedData) data = cloneData(lastSavedData);
      notice = 'บันทึกไม่สำเร็จ: ' + String(error?.message || 'ไม่ทราบสาเหตุ') + ' · คืนข้อมูลเป็นรายการที่บันทึกสำเร็จล่าสุดแล้ว';
      render();
      alert('บันทึกไม่สำเร็จ: ' + String(error?.message || 'ไม่ทราบสาเหตุ') + '\nระบบคืนข้อมูลเป็นรายการที่บันทึกสำเร็จล่าสุดแล้ว กรุณาลองใหม่');
      return false;
    });
    return saveQueue;
  }
  function nav() {
    const items = [['overview','ภาพรวม','layout-dashboard'],['health','สุขภาพของฉัน','heart-pulse'],['schedule','ตารางชีวิต','calendar-days'],['time','บันทึกเวลา','clock'],['exercise','ออกกำลังกาย','dumbbell'],['nutrition','โภชนาการ','utensils'],['body','ข้อมูลร่างกาย','activity'],['reports','รายงาน','chart-no-axes-combined'],['account','บัญชีของฉัน','user-round'],['settings','ตั้งค่า','settings']];
    $('#nav').innerHTML = items.map(([id,label]) => '<button type="button" class="nav-item '+(page===id?'active':'')+'" data-page="'+id+'">'+label+'</button>').join('');
  }
  function header() {
    $('#today-label') && ($('#today-label').textContent = fmtDate(selectedDate));
    $('#global-date').value = selectedDate;
    $('#sync-account-button').textContent = 'ซิงก์ข้อมูลบัญชี';
    $('#notice').textContent = notice;
  }
  function activityList(date) {
    return data.activities.filter(a => a.date === date).sort((a,b) => a.start.localeCompare(b.start));
  }
  function dateInput(value, name='date') {
    return '<label>วันที่<input type="date" name="'+name+'" value="'+esc(value || selectedDate)+'" required></label>';
  }
  function categoryOptions(value) {
    return D.CATEGORIES.map(c => '<option '+(c===value?'selected':'')+' value="'+esc(c)+'">'+esc(c)+'</option>').join('');
  }
  function card(title, body, extra='') { return '<section class="panel '+extra+'"><div class="panel-heading"><h2>'+title+'</h2></div>'+body+'</section>'; }
  function stat(label,value,sub='') { return '<article class="stat-card"><span>'+label+'</span><strong>'+value+'</strong><small>'+sub+'</small></article>'; }
  function formField(label, input) { return '<label>'+label+input+'</label>'; }

  const healthAreas = [
    ['head','ศีรษะ'],['chest','หน้าอก'],['abdomen','หน้าท้อง'],['leftArm','แขนซ้าย'],['rightArm','แขนขวา'],
    ['back','แผ่นหลัง'],['hips','สะโพก'],['leftLeg','ขาซ้าย'],['rightLeg','ขาขวา']
  ];
  function healthBodySvg() {
    const front = healthBodySide === 'front';
    const zones = front
      ? [['head',130,48],['chest',130,130],['abdomen',130,190],['leftArm',62,155],['rightArm',198,155],['hips',130,245],['leftLeg',105,345],['rightLeg',155,345]]
      : [['head',130,48],['back',130,155],['leftArm',62,155],['rightArm',198,155],['hips',130,245],['leftLeg',105,345],['rightLeg',155,345]];
    const figure = '<g class="health-silhouette"><circle cx="130" cy="48" r="27"/><path d="M115 76 L145 76 L150 101 Q169 103 180 115 L173 221 Q160 245 145 249 L115 249 Q100 245 87 221 L80 115 Q91 103 110 101 Z"/><path d="M83 111 Q67 108 58 125 L35 220 Q31 237 44 241 Q57 245 63 228 L94 151 Z"/><path d="M177 111 Q193 108 202 125 L225 220 Q229 237 216 241 Q203 245 197 228 L166 151 Z"/><path d="M105 239 L130 249 L124 389 Q123 407 107 407 Q91 407 90 389 L88 274 Z"/><path d="M130 249 L155 239 L172 274 L170 389 Q169 407 153 407 Q137 407 136 389 Z"/><path d="M91 389 Q105 396 124 389 L118 423 Q115 437 96 437 L77 437 Q72 433 79 424 Z"/><path d="M136 389 Q155 396 169 389 L181 424 Q188 433 183 437 L164 437 Q145 437 142 423 Z"/></g>';
    const marks = zones.map(([id,x,y]) => '<g class="health-zone '+(selectedHealthArea===id?'selected':'')+'" data-body-area="'+id+'" role="button" tabindex="0" aria-label="เลือก'+(healthAreas.find(a=>a[0]===id)?.[1]||id)+'"><circle cx="'+x+'" cy="'+y+'" r="'+(id==='head'?18:22)+'"/><circle class="health-zone-core" cx="'+x+'" cy="'+y+'" r="5"/></g>').join('');
    const backDetail = front ? '<path class="body-detail" d="M104 119 Q130 133 156 119 M103 181 Q130 192 157 181"/>' : '<path class="body-detail" d="M130 111 L130 232 M101 127 Q130 144 159 127 M102 183 Q130 199 158 183"/>';
    return '<svg class="health-human-svg" viewBox="0 0 260 465" role="img" aria-label="โครงร่างมนุษย์สีขาว มุมมอง'+(front?'ด้านหน้า':'ด้านหลัง')+'">'+figure+backDetail+marks+'</svg>';
  }
  function healthAssessmentChart(h) {
    const rows=[];
    const add=(name,value,unit,status,detail,ratio=null,range=null)=>{
      const safeRatio=ratio===null?0:Math.max(0,Math.min(100,ratio));
      rows.push('<div class="health-chart-row"><div class="health-chart-heading"><b>'+name+'</b><span class="health-status '+status+'">'+({good:'อยู่ในเกณฑ์อ้างอิง',low:'ต่ำกว่าเกณฑ์',high:'สูงกว่าเกณฑ์',goal:'ใกล้เป้าหมาย',unknown:'ยังประเมินไม่ได้'}[status]||'ยังประเมินไม่ได้')+'</span></div><div class="health-chart-value">'+value+(unit?' '+unit:'')+'</div>'+(ratio===null?'<div class="health-chart-track unknown"><i></i></div>':'<div class="health-chart-track"><i style="width:'+safeRatio+'%"></i>'+(range?'<span class="health-chart-range" style="left:'+range[0]+'%;width:'+(range[1]-range[0])+'%"></span>':'')+'</div>')+'<small>'+detail+'</small></div>');
    };
    const sleep=h.sleep.average7;
    if(sleep===null||h.sleep.days7<3)add('การนอนเฉลี่ย 7 วัน',sleep===null?'ไม่มีข้อมูล':sleep.toFixed(1),'ชม.','unknown','ต้องมีข้อมูลอย่างน้อย 3 คืนเพื่อสรุปแนวโน้ม');
    else add('การนอนเฉลี่ย 7 วัน',sleep.toFixed(1),'ชม.',sleep<7?'low':sleep>9?'high':'good','ช่วงอ้างอิงผู้ใหญ่ 7–9 ชั่วโมง/คืน · มีข้อมูล '+h.sleep.days7+' คืน',sleep/10*100,[70,90]);
    if(h.body.bmi===null)add('ดัชนีมวลกาย (BMI)','ไม่มีข้อมูล','','unknown','ต้องมีน้ำหนักและส่วนสูงที่บันทึกไว้');
    else add('ดัชนีมวลกาย (BMI)',h.body.bmi.toFixed(1),'',h.body.bmi<18.5?'low':h.body.bmi>=25?'high':'good','เกณฑ์คัดกรองผู้ใหญ่ทั่วไป 18.5–24.9 · ไม่ใช่การวินิจฉัย',h.body.bmi/35*100,[18.5/35*100,24.9/35*100]);
    const nutritionNames={calories:'พลังงาน',protein:'โปรตีน',carbs:'คาร์โบไฮเดรต',fat:'ไขมัน'};
    for(const key of Object.keys(nutritionNames)){
      const t=h.nutrition.targets[key];
      if(!t){add(nutritionNames[key],'ยังไม่ตั้งเป้า','','unknown','ตั้งเป้าหมายส่วนบุคคลก่อนจึงเปรียบเทียบได้');continue;}
      const pct=t.ratio*100;
      add(nutritionNames[key],Math.round(t.actual)+' / '+t.target,key==='calories'?'kcal':'g',pct<80?'low':pct>120?'high':'goal','เทียบเป้าหมายที่คุณตั้งไว้ · จากอาหารที่บันทึกวันนี้',pct);
    }
    add('กิจกรรมทางกาย',h.activity.movementMinutes7,'นาที','unknown','เวลาที่บันทึก 7 วัน · ยังไม่ทราบความหนัก จึงเทียบเกณฑ์กิจกรรมระดับปานกลาง/หนักไม่ได้',null);
    const water=h.readiness?.water??h.body.latest?.water;
    add('ปริมาณน้ำดื่ม',water==null?'ไม่มีข้อมูล':water,'มล.','unknown','แสดงค่าที่บันทึกเท่านั้น · ยังไม่มีเป้าหมายเฉพาะบุคคล จึงไม่ตัดสินว่าต่ำหรือสูง',null);
    return '<div class="health-chart-legend"><span><i class="good"></i>อยู่ในเกณฑ์</span><span><i class="low"></i>ต่ำกว่า</span><span><i class="high"></i>สูงกว่า</span><span><i class="unknown"></i>ไม่มีเกณฑ์/ข้อมูลไม่พอ</span></div><div class="health-assessment-chart">'+rows.join('')+'</div><p class="health-chart-note">เกณฑ์การนอนและ BMI เป็นค่าอ้างอิงทั่วไป ไม่ใช่การวินิจฉัยเฉพาะบุคคล ส่วนโภชนาการเทียบกับเป้าหมายที่คุณตั้งเอง และกิจกรรมจะยังไม่ตัดสินระดับความเพียงพอหากไม่ทราบความหนักของกิจกรรม</p>';
  }
  function healthRadarChart(h, readiness) {
    const nutritionKeys=['calories','protein','carbs','fat'];
    const targets=nutritionKeys.map(key=>h.nutrition.targets[key]).filter(Boolean);
    const nutritionScore=targets.length?targets.reduce((sum,t)=>{
      const ratio=Number(t.ratio);
      return sum+(ratio<.8?ratio*125:ratio<=1.2?100:Math.max(0,100-(ratio-1.2)*80));
    },0)/targets.length:null;
    const sleepScore=h.sleep.average7===null||h.sleep.days7<3?null:Math.max(0,100-Math.max(0,7-h.sleep.average7, h.sleep.average7-9)*22);
    const bmi=h.body.bmi;
    const bmiScore=bmi===null?null:bmi<18.5?Math.max(0,100-(18.5-bmi)*9):bmi>=25?Math.max(0,100-(bmi-24.9)*7):100;
    const strengthScore=typeof h.activity.strengthDays7==='number'?Math.min(100,h.activity.strengthDays7/2*100):null;
    const recoveryValues=[];
    if(Number(readiness.sleepQuality)>=1&&Number(readiness.sleepQuality)<=5)recoveryValues.push(Number(readiness.sleepQuality)/5*100);
    if(Number(readiness.energy)>=1&&Number(readiness.energy)<=5)recoveryValues.push(Number(readiness.energy)/5*100);
    if(Number(readiness.stress)>=1&&Number(readiness.stress)<=5)recoveryValues.push((6-Number(readiness.stress))/5*100);
    const recoveryScore=recoveryValues.length?recoveryValues.reduce((x,y)=>x+y,0)/recoveryValues.length:null;
    const axes=[
      {name:'การนอน',score:sleepScore,detail:sleepScore===null?'ต้องมีข้อมูลอย่างน้อย 3 คืน':h.sleep.average7.toFixed(1)+' ชม. เฉลี่ย 7 วัน'},
      {name:'โภชนาการ',score:nutritionScore,detail:nutritionScore===null?'ยังไม่ได้ตั้งเป้าหมายอาหาร':targets.length+' เป้าหมายที่ตั้งไว้'},
      {name:'BMI',score:bmiScore,detail:bmi===null?'ไม่มีน้ำหนัก/ส่วนสูง': 'BMI '+bmi.toFixed(1)+' · ตัวชี้วัดคัดกรอง'},
      {name:'ฝึกกล้ามเนื้อ',score:strengthScore,detail:h.activity.strengthDays7+' วันใน 7 วัน · เทียบเป้าหมาย 2 วัน'},
      {name:'การฟื้นตัว',score:recoveryScore,detail:recoveryScore===null?'ยังไม่มีคะแนนประเมินตนเอง':'จากคุณภาพการนอน พลังงาน และความเครียด'},
      {name:'น้ำดื่ม',score:null,detail:'ยังไม่มีเป้าหมายน้ำเฉพาะบุคคล'}
    ];
    const cx=250,cy=190,r=140;
    const point=(index,scale)=>{const angle=(-90+index*60)*Math.PI/180;return [cx+Math.cos(angle)*r*scale,cy+Math.sin(angle)*r*scale]};
    const poly=(scale)=>axes.map((_,i)=>point(i,scale).map(n=>n.toFixed(1)).join(',')).join(' ');
    const grid=[20,40,60,80,100].map(v=>'<polygon points="'+poly(v/100)+'" class="health-radar-grid"/>').join('');
    const spokes=axes.map((_,i)=>{const p=point(i,1);return '<line x1="'+cx+'" y1="'+cy+'" x2="'+p[0].toFixed(1)+'" y2="'+p[1].toFixed(1)+'" class="health-radar-axis"/>'}).join('');
    const valid=axes.map((a,i)=>a.score===null?null:point(i,Math.max(0,Math.min(100,a.score))/100));
    let plotted='';
    if(axes.every(a=>a.score!==null))plotted='<polygon points="'+valid.map(p=>p.map(n=>n.toFixed(1)).join(',')).join(' ')+'" class="health-radar-area"/>';
    else plotted=valid.map((p,i)=>{const next=(i+1)%6;if(!p||!valid[next])return '';return '<line x1="'+p[0].toFixed(1)+'" y1="'+p[1].toFixed(1)+'" x2="'+valid[next][0].toFixed(1)+'" y2="'+valid[next][1].toFixed(1)+'" class="health-radar-segment"/>'}).join('');
    const dots=valid.map(p=>p?'<circle cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="7" class="health-radar-dot"/>':'').join('');
    const labels=axes.map((a,i)=>{const p=point(i,1.22);const anchor=p[0]<cx-12?'end':p[0]>cx+12?'start':'middle';return '<text x="'+p[0].toFixed(1)+'" y="'+(p[1]+4).toFixed(1)+'" text-anchor="'+anchor+'" class="health-radar-label">'+a.name+'</text>'}).join('');
    const list=axes.map(a=>'<div class="health-radar-item"><b>'+a.name+'</b><strong>'+(a.score===null?'—':Math.round(a.score)+'/100')+'</strong><small>'+a.detail+'</small><span class="health-status '+(a.score===null?'unknown':a.score>=80?'good':a.score>=60?'goal':'low')+'">'+(a.score===null?'ยังไม่มีเกณฑ์/ข้อมูล':a.score>=80?'ระดับเป้าหมาย':a.score>=60?'ควรติดตาม':'ควรปรับปรุง')+'</span></div>').join('');
    return '<div class="health-radar-wrap"><svg class="health-radar-svg" viewBox="0 0 500 390" role="img" aria-label="กราฟเรดาร์ประเมินสุขภาพ 6 ด้าน">'+grid+spokes+plotted+dots+labels+'</svg><div class="health-radar-list">'+list+'</div></div><p class="health-chart-note">คะแนนเป็นดัชนีภาพรวมเพื่อช่วยติดตามพฤติกรรม ไม่ใช่คะแนนสุขภาพทางการแพทย์ แกนที่ไม่มีข้อมูลจะเว้นว่าง ไม่คิดเป็นศูนย์ และไม่เชื่อมปิดรูปหกเหลี่ยมเพื่อไม่ให้เข้าใจว่ามีผลประเมินแล้ว</p>';
  }

  function healthAiMarkup() {
    const current=healthAiDate===selectedDate;
    let body='<p class="muted small-text">ให้ Gemini ช่วยอ่านข้อมูลที่บันทึก เปรียบเทียบกับเกณฑ์สุขภาวะทั่วไป และสรุปจุดเด่น จุดที่ควรใส่ใจ พร้อมคำแนะนำที่ทำได้จริง</p>';
    if(healthAiLoading)body='<div class="health-ai-loading"><b>Gemini กำลังประเมินข้อมูลสุขภาพ…</b><small>กำลังเทียบข้อมูลที่บันทึกกับเกณฑ์อ้างอิงทั่วไป</small></div>';
    else if(current&&healthAiInsight)body='<div class="health-ai-result">'+esc(healthAiInsight).replace(/\n/g,'<br>')+'</div>';
    else if(current&&healthAiError)body='<div class="health-ai-error">'+esc(healthAiError)+'</div>';
    const allowed=data.trainingProfile?.shareWithGemini!==false;
    return '<div class="health-ai-intro"><span class="health-ai-mark">AI</span><div><b>ความคิดเห็นด้านสุขภาพจาก Gemini</b><small>ประเมินตามเกณฑ์อ้างอิงทั่วไป ไม่ใช่การวินิจฉัย</small></div></div>'+body+(!allowed?'<p class="health-ai-consent">ปิดการแชร์ข้อมูลให้ Gemini อยู่ กรุณาเปิดอนุญาตในโปรไฟล์การฝึกก่อน</p>':'')+'<div class="health-ai-actions"><button type="button" class="primary-button" id="health-ai-review" '+(healthAiLoading||!allowed?'disabled':'')+'>'+(healthAiLoading?'กำลังวิเคราะห์…':current&&healthAiInsight?'วิเคราะห์ใหม่':'ให้ AI วิเคราะห์สุขภาพ')+'</button><small>ใช้โควต้า Gemini ของบัญชี · ไม่ส่งชื่อหรือข้อมูลระบุตัวตน</small></div>';
  }
  async function requestHealthInsight() {
    if(healthAiLoading)return;
    if(data.trainingProfile?.shareWithGemini===false){healthAiError='คุณปิดการแชร์ข้อมูลให้ Gemini ไว้ กรุณาเปิดอนุญาตในโปรไฟล์การฝึกก่อน';healthAiDate=selectedDate;render();return;}
    const date=selectedDate,h=H.analyze(data,date),readiness=h.readiness||{},latest=h.body.latest||{};
    const shareNutrition=data.trainingProfile?.shareNutritionWithGemini===true;
    const nutrition=shareNutrition?{calories:h.nutrition.today.calories,protein:h.nutrition.today.protein,carbs:h.nutrition.today.carbs,fat:h.nutrition.today.fat,targets:Object.fromEntries(['calories','protein','carbs','fat'].map(key=>[key,h.nutrition.targets[key]?.target||0]))}:null;
    const review={sleepAverageHours:h.sleep.average7,sleepNights:h.sleep.days7,bmi:h.body.bmi,weightKg:latest.weight??null,heightCm:latest.height??null,strengthDays7:h.activity.strengthDays7,activityMinutes7:h.activity.movementMinutes7,waterMl:readiness.water??latest.water??null,shareNutrition,nutrition};
    healthAiLoading=true;healthAiError='';healthAiInsight='';healthAiDate=date;render();
    try{
      const {data:sessionData}=await window.LHPAuth.getClient().auth.getSession();
      const token=sessionData?.session?.access_token;
      if(!token)throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
      const response=await fetch('/api/workout-coach',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({mode:'health_review',date,message:'ช่วยประเมินข้อมูลสุขภาพตามเกณฑ์อ้างอิงทั่วไป พร้อมจุดเด่น จุดที่ควรใส่ใจ ข้อมูลที่ยังขาด และคำแนะนำที่ทำได้จริง',healthReview:review})});
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error||'ขอให้ Gemini วิเคราะห์ไม่สำเร็จ');
      if(!result.reply)throw new Error('Gemini ไม่ได้ส่งความคิดเห็นกลับมา กรุณาลองใหม่');
      healthAiInsight=result.reply;
    }catch(error){healthAiError=String(error?.message||'เกิดข้อผิดพลาดระหว่างวิเคราะห์');}
    finally{healthAiLoading=false;if(page==='health')render();}
  }
  function renderHealth() {
    const h = H.analyze(data, selectedDate);
    const latest = h.readiness || {};
    const areaLabel = healthAreas.find(x=>x[0]===selectedHealthArea)?.[1] || 'ร่างกาย';
    const sleepText = value => value===null||value===undefined ? 'ยังไม่มีข้อมูล' : Number(value).toLocaleString('th-TH',{maximumFractionDigits:1})+' ชม.';
    const metric = (label,value,note='') => '<div class="health-metric"><span>'+label+'</span><b>'+value+'</b><small>'+note+'</small></div>';
    const targetRows = Object.entries({calories:['พลังงาน','kcal'],protein:['โปรตีน','g'],carbs:['คาร์โบไฮเดรต','g'],fat:['ไขมัน','g']}).map(([key,meta])=>{
      const t=h.nutrition.targets[key];
      if(!t)return '<div class="health-target-row"><span>'+meta[0]+'</span><b>ยังไม่ได้ตั้งเป้าหมาย</b><small>ตั้งค่าได้ในเมนูตั้งค่าเว็บไซต์</small></div>';
      const ratio=Math.max(0,Math.min(100,t.ratio*100));
      const state=t.ratio<.8?'ยอดบันทึกยังต่ำกว่าเป้าหมาย':t.ratio>1.2?'ยอดบันทึกสูงกว่าเป้าหมาย':'ยอดบันทึกใกล้เป้าหมาย';
      return '<div class="health-target-row"><div><span>'+meta[0]+'</span><b>'+Math.round(t.actual).toLocaleString('th-TH')+' / '+t.target.toLocaleString('th-TH')+' '+meta[1]+'</b></div><div class="health-progress"><i style="width:'+ratio+'%"></i></div><small>'+state+' · คำนวณจากรายการที่บันทึกแล้ว</small></div>';
    }).join('');
    const m=h.body.latest;
    let areaContent='';
    if(selectedHealthArea==='head') areaContent=metric('เฉลี่ยการนอน 7 วัน',sleepText(h.sleep.average7),'อิงจากบันทึกการนอนที่มี')+metric('พลังงานวันนี้',latest.energy?latest.energy+'/5':'ยังไม่มีข้อมูล','ค่าประเมินตนเอง');
    else if(selectedHealthArea==='chest') areaContent=metric('ชีพจรขณะพัก',m?.restingHeartRate?m.restingHeartRate+' ครั้ง/นาที':'ยังไม่มีข้อมูล','ค่าที่กรอกเอง ไม่ใช่การประเมินโรคหัวใจ')+metric('เวลาออกกำลังกาย 7 วัน',h.activity.movementMinutes7+' นาที','เวลาที่บันทึก ไม่ทราบระดับความหนัก');
    else if(selectedHealthArea==='abdomen') areaContent=metric('พลังงานวันนี้',Math.round(h.nutrition.today.calories)+' kcal',h.nutrition.today.entries+' รายการอาหาร')+metric('โปรตีนวันนี้',h.nutrition.today.protein.toFixed(1)+' g','อิงจากอาหารที่บันทึก');
    else if(selectedHealthArea==='back') areaContent=metric('ข้อมูลเฉพาะแผ่นหลัง','ยังไม่มีข้อมูล','ยังไม่มีการวัดท่าทางหรืออาการเฉพาะจุด');
    else if(selectedHealthArea==='hips') areaContent=metric('ข้อมูลเฉพาะสะโพก','ยังไม่มีข้อมูล','ยังไม่มีการวัดช่วงการเคลื่อนไหวหรืออาการเฉพาะจุด');
    else areaContent=metric('จำนวนวันที่มีบันทึกการฝึก',h.activity.strengthDays7+' วัน','ในช่วง 7 วันที่เลือก')+metric('จำนวนครั้งที่บันทึก',h.activity.workoutSessions7+' ครั้ง','ไม่ใช่การวัดกำลังกล้ามเนื้อเฉพาะจุด');
    const systems = [
      ['ระบบประสาทและการนอน',sleepText(h.sleep.average7),'เฉลี่ยจาก '+h.sleep.days7+' วันที่มีข้อมูล','การนอนและความเครียดเป็นข้อมูลที่ผู้ใช้บันทึก ไม่ใช่ผลตรวจระบบประสาท'],
      ['หัวใจและการไหลเวียน',m?.restingHeartRate?m.restingHeartRate+' ครั้ง/นาที':'ยังไม่มีชีพจรพัก',h.activity.movementMinutes7+' นาทีออกกำลังกายที่บันทึกใน 7 วัน','ไม่มีข้อมูลความดันหรือผลตรวจหัวใจ จึงประเมินสุขภาพหัวใจไม่ได้'],
      ['กล้ามเนื้อและกระดูก',h.activity.strengthDays7+' วันฝึก',h.activity.workoutSessions7+' รายการฝึกใน 7 วัน','ยังไม่มีข้อมูลความแข็งแรงหรือมวลกระดูกโดยตรง'],
      ['โภชนาการและการย่อยอาหาร',h.nutrition.today.entries+' รายการอาหาร',Math.round(h.nutrition.today.calories)+' kcal ที่บันทึกวันนี้','ยังไม่มีข้อมูลใยอาหาร วิตามิน แร่ธาตุ หรืออาการทางเดินอาหารครบถ้วน'],
      ['น้ำหนักและการเผาผลาญ',h.body.bmi?('BMI '+h.body.bmi.toFixed(1)):'ยังคำนวณ BMI ไม่ได้',m?.weight?('น้ำหนัก '+m.weight+' kg'):'ยังไม่มีน้ำหนักล่าสุด','BMI เป็นเพียงตัวชี้วัดคัดกรอง ไม่ใช่ผลตรวจระบบเผาผลาญ'],
      ['การดื่มน้ำ',latest.water!=null?latest.water+' มล.':m?.water!=null?m.water+' มล.':'ยังไม่มีข้อมูล',latest.water!=null?'ข้อมูลที่บันทึกในวันที่เลือก':m?.water!=null?'ข้อมูลจากบันทึกร่างกายล่าสุด':'ยังไม่มีข้อมูล','ไม่มีเป้าหมายเฉพาะบุคคล จึงไม่ตัดสินว่าดื่มน้ำน้อยหรือมาก'],
      ['ระบบหายใจและภูมิคุ้มกัน','ยังไม่มีข้อมูลเฉพาะ','ไม่มีค่าที่ใช้ประเมินโดยตรง','ไม่สามารถประเมินการทำงานของปอดหรือภูมิคุ้มกันจากบันทึกกิจวัตรได้']
    ];
    const sleepInsight = h.sleep.days7<3 ? 'มีข้อมูลการนอนน้อยกว่า 3 คืน จึงยังสรุปแนวโน้มไม่ได้' : h.sleep.average7<7 ? 'ค่าเฉลี่ยที่บันทึกต่ำกว่า 7 ชั่วโมงต่อคืน ควรลองติดตามเวลาเข้านอนและตื่นนอนต่อเนื่อง' : 'ค่าเฉลี่ยที่บันทึกอยู่ที่ 7 ชั่วโมงขึ้นไปต่อคืน';
    const readinessForm = '<form id="health-daily-form" class="form-grid health-entry-form">'+
      formField('วันที่บันทึก','<input type="date" name="date" value="'+selectedDate+'" required>')+
      formField('เวลาเข้านอน','<input type="time" name="sleepStart" value="'+esc(latest.sleepStart||'')+'">')+
      formField('เวลาตื่นนอน','<input type="time" name="wakeTime" value="'+esc(latest.wakeTime||'')+'">')+
      formField('ปริมาณน้ำดื่ม (มล.)','<input type="number" name="water" min="0" max="10000" step="50" value="'+esc(latest.water??'')+'" placeholder="เช่น 2000">')+
      formField('คุณภาพการนอน (1–5)','<select name="sleepQuality"><option value="">ยังไม่ระบุ</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'" '+(Number(latest.sleepQuality)===n?'selected':'')+'>'+n+(n===1?' · แย่มาก':n===5?' · ดีมาก':'')+'</option>').join('')+'</select>')+
      formField('พลังงานระหว่างวัน (1–5)','<select name="energy"><option value="">ยังไม่ระบุ</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'" '+(Number(latest.energy)===n?'selected':'')+'>'+n+'</option>').join('')+'</select>')+
      formField('ความเครียด (1–5)','<select name="stress"><option value="">ยังไม่ระบุ</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'" '+(Number(latest.stress)===n?'selected':'')+'>'+n+'</option>').join('')+'</select>')+
      formField('หมายเหตุ (ไม่บังคับ)','<input name="notes" maxlength="300" value="'+esc(latest.notes||'')+'" placeholder="เช่น ตื่นกลางดึก รู้สึกสดชื่น">')+
      '<div class="form-actions"><button class="primary-button" type="submit">บันทึกข้อมูลประจำวัน</button></div></form>';
    return '<div class="page-title"><div><p class="eyebrow">PERSONAL HEALTH CENTER</p><h1>สุขภาพของฉัน</h1><p class="muted">ภาพรวมจากข้อมูลที่คุณบันทึกจริง · วันที่ '+fmtDate(selectedDate)+'</p></div><div class="date-control"><input type="date" id="health-date" value="'+selectedDate+'"></div></div>'+
      '<div class="stats-grid health-stats">'+stat('การนอนเฉลี่ย 7 วัน',sleepText(h.sleep.average7),h.sleep.days7+' วันที่มีข้อมูล')+stat('พลังงานวันนี้',Math.round(h.nutrition.today.calories)+' kcal',h.nutrition.today.entries+' รายการอาหาร')+stat('การฝึก 7 วัน',h.activity.workoutSessions7+' ครั้ง',h.activity.strengthDays7+' วันที่มีการฝึก')+stat('น้ำหนักล่าสุด',m?.weight?m.weight+' kg':'ยังไม่มีข้อมูล',m?.date?'บันทึก '+fmtDate(m.date):'เพิ่มได้ในข้อมูลร่างกาย')+'</div>'+
      card('กราฟเรดาร์ภาพรวม 6 ด้าน',healthRadarChart(h,latest),'health-radar-feature')+
      '<div class="content-grid health-main-grid"><div>'+card('ความคิดเห็นจาก AI',healthAiMarkup(),'health-ai-panel')+card('โครงร่างร่างกาย 2D','<div class="body-view-switch"><button type="button" data-health-side="front" class="'+(healthBodySide==='front'?'active':'')+'">ด้านหน้า</button><button type="button" data-health-side="back" class="'+(healthBodySide==='back'?'active':'')+'">ด้านหลัง</button></div><div class="health-body-stage">'+healthBodySvg()+'</div><div class="body-area-legend"><span>เลือกตำแหน่งบนร่างกายเพื่อดูข้อมูลที่เกี่ยวข้อง</span><small>สีไฮไลต์แสดงตำแหน่งที่เลือก ไม่ใช่การวินิจฉัย</small></div>')+
      card('ระบบต่าง ๆ ของร่างกาย',systems.map(([title,value,sub,note])=>'<article class="health-system-card"><div><b>'+title+'</b><strong>'+value+'</strong><small>'+sub+'</small><p>'+note+'</p></div></article>').join(''))+'</div><div>'+card('ข้อมูลของ: '+areaLabel,areaContent+'<p class="health-disclaimer">ข้อมูลในตำแหน่งนี้เป็นเพียงตัวชี้วัดที่เกี่ยวข้องจากบันทึก ไม่สามารถยืนยันความผิดปกติของอวัยวะหรือกล้ามเนื้อได้</p>')+
      card('กราฟประเมินสุขภาพ',healthAssessmentChart(h))+card('โภชนาการวันนี้',targetRows+'<div class="button-row"><button type="button" class="secondary-button" data-go="nutrition">ไปบันทึกอาหาร</button><button type="button" class="secondary-button" data-go="settings">ตั้งเป้าหมายโภชนาการ</button></div>')+
      card('บันทึกการนอนและความพร้อม',readinessForm+'<p class="muted small-text">ระบบจะบันทึกใน readinessLogs เดิมของบัญชี ไม่สร้างตารางสุขภาพใหม่ หากกรอกเวลาเข้านอนและตื่นนอน ระบบจะคำนวณชั่วโมงนอนให้อัตโนมัติ</p>')+'</div></div>'+
      card('ข้อมูลร่างกายและกิจกรรมเพิ่มเติม','<div class="button-row"><button type="button" class="secondary-button" data-go="body">จัดการข้อมูลร่างกาย</button><button type="button" class="secondary-button" data-go="exercise">ประวัติออกกำลังกาย</button><button type="button" class="secondary-button" data-go="time">บันทึกกิจกรรมและเวลา</button></div>')+
      '<p class="health-footnote">การวิเคราะห์นี้เป็นข้อมูลเพื่อดูแลสุขภาวะ ไม่ใช่การวินิจฉัยโรค การขาดวิตามิน/แร่ธาตุ ความผิดปกติของอวัยวะ หรือภาวะทางการแพทย์ต้องอาศัยข้อมูลเฉพาะและอาจต้องตรวจโดยบุคลากรทางการแพทย์</p>';
  }
  function bindHealth() {
    $('#health-ai-review')?.addEventListener('click',requestHealthInsight);
    $('#health-date')?.addEventListener('change',e=>{selectedDate=e.target.value;render()});
    $('[data-health-side]').forEach(button=>button.addEventListener('click',()=>{healthBodySide=button.dataset.healthSide;render()}));
    $('.health-zone').forEach(zone=>{
      const select=()=>{selectedHealthArea=zone.dataset.bodyArea;render()};
      zone.addEventListener('click',select);
      zone.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});
    });
    $('#health-daily-form')?.addEventListener('submit',async e=>{
      e.preventDefault();
      const f=new FormData(e.currentTarget),date=String(f.get('date')||'');
      if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(date)){alert('กรุณาเลือกวันที่บันทึกให้ถูกต้อง');return;}
      const start=String(f.get('sleepStart')||''),end=String(f.get('wakeTime')||'');
      if(Boolean(start)!==Boolean(end)){alert('กรุณากรอกเวลาเข้านอนและเวลาตื่นนอนให้ครบทั้งคู่');return;}
      const previous=[...(data.readinessLogs||[])].filter(x=>x.date===date).sort((a,b)=>(Date.parse(b.updatedAt||b.createdAt||0)||0)-(Date.parse(a.updatedAt||a.createdAt||0)||0))[0];
      const sleep=start&&end?H.sleepDuration(start,end):(previous?.sleep??null);
      if(start&&end&&sleep===null){alert('รูปแบบเวลาไม่ถูกต้อง');return;}
      const optional=key=>f.get(key)===''?null:Number(f.get(key));
      const water=optional('water'),sleepQuality=optional('sleepQuality'),energy=optional('energy'),stress=optional('stress');
      if(water!==null&&water>10000){alert('ปริมาณน้ำดื่มต้องไม่เกิน 10,000 มล. ต่อรายการ');return;}
      if([sleepQuality,energy,stress].some(value=>value!==null&&(!Number.isInteger(value)||value<1||value>5))){alert('คะแนนคุณภาพการนอน พลังงาน และความเครียดต้องอยู่ระหว่าง 1–5');return;}
      const entry={...(previous||{}),id:previous?.id||uid(),date,sleep,sleepStart:start||null,wakeTime:end||null,water,sleepQuality,energy,stress,notes:String(f.get('notes')||'').trim(),createdAt:previous?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
      if(Object.values(entry).some(v=>typeof v==='number'&&(!Number.isFinite(v)||v<0)))return alert('กรุณาตรวจสอบตัวเลขที่กรอก');
      if(previous)data.readinessLogs=data.readinessLogs.map(x=>x.id===previous.id?entry:x);else data.readinessLogs.push(entry);
      selectedDate=date;
      await save('บันทึกข้อมูลสุขภาพประจำวันแล้ว');
    });
  }

  function renderOverview() {
    const acts = activityList(selectedDate);
    const logs = D.sumTimeLogs(data.timeLogs,{start:selectedDate,end:selectedDate});
    const nutrition = D.sumNutrition(data.meals,selectedDate);
    const latest = data.measurements.filter(x=>x.date<=selectedDate).sort((a,b)=>b.date.localeCompare(a.date))[0];
    const done = acts.filter(a=>a.status==='completed').length;
    const recentWorkouts = data.workouts.filter(x=>x.date===selectedDate).length;
    const oldDataNotice = legacyCount ? '<div class="notice">พบข้อมูลจากต้นแบบเดิม '+legacyCount+' รายการ ข้อมูลเดิมยังไม่ถูกลบและยังอยู่ในเบราว์เซอร์ แต่ยังไม่ย้ายเข้าระบบใหม่นี้อัตโนมัติ เพื่อไม่กำหนดวันที่ให้ข้อมูลเก่าแทนคุณ</div>' : '';
    const upcoming = acts.filter(a=>a.status!=='completed' && a.status!=='skipped').slice(0,5);
    return '<div class="page-title"><div><p class="eyebrow">LIFE & HEALTH PLANNER</p><h1>ภาพรวมวันนี้</h1><p class="muted">วางแผนให้พอดีกับชีวิตจริง แล้วค่อย ๆ ดูความเปลี่ยนแปลงจากข้อมูลของคุณ</p></div><div class="date-control"><input type="date" id="overview-date" value="'+selectedDate+'"></div></div>'+oldDataNotice+
      '<div class="stats-grid">'+stat('กิจกรรมวันนี้',acts.length+' รายการ',done+' รายการเสร็จแล้ว')+stat('เวลาที่บันทึก',fmtHours(logs.minutes),logs.count+' รายการ')+stat('พลังงานที่บันทึก',Math.round(nutrition.calories)+' kcal',nutrition.count+' มื้อ / รายการ')+stat('การฝึกวันนี้',recentWorkouts+' ครั้ง',latest?'น้ำหนักล่าสุด '+latest.weight+' kg':'ยังไม่มีข้อมูลร่างกาย')+'</div>'+
      '<div class="content-grid">'+card('แผนวันนี้',upcoming.length?'<div class="timeline">'+upcoming.map(a=>'<div class="timeline-item"><time>'+esc(a.start)+' – '+esc(a.end)+'</time><div><b>'+esc(a.title)+'</b><small>'+esc(a.category)+' · '+esc(a.status==='completed'?'เสร็จแล้ว':a.status==='skipped'?'ข้าม':'ตามแผน')+'</small></div></div>').join('')+'</div>':'<div class="empty-state">วันนี้ยังไม่มีแผนกิจกรรม <button class="text-button" data-go="schedule">เพิ่มกิจกรรม</button></div>')+
      card('สรุปที่ควรรู้','<div class="summary-line"><span>กิจกรรมที่เสร็จแล้ว</span><b>'+done+' / '+acts.length+'</b></div><div class="progress"><i style="width:'+(acts.length?done/acts.length*100:0)+'%"></i></div><div class="summary-line"><span>โปรตีนที่บันทึก</span><b>'+Math.round(nutrition.protein)+' g</b></div><div class="summary-line"><span>เวลาจริงที่บันทึก</span><b>'+fmtHours(logs.minutes)+'</b></div><p class="muted small-text">ตัวเลขจะแสดงตามข้อมูลที่คุณบันทึกเท่านั้น ไม่เติมข้อมูลที่ขาดหาย</p>')+'</div>';
  }
  function renderSchedule() {
    const list = activityList(selectedDate);
    const rows = list.map(a => '<article class="activity-row"><div class="activity-time">'+esc(a.start)+'<span>ถึง</span>'+esc(a.end)+'</div><div class="activity-main"><b>'+esc(a.title)+'</b><small>'+esc(a.category)+(a.notes?' · '+esc(a.notes):'')+'</small><span class="status '+esc(a.status)+'">'+({planned:'ตามแผน',completed:'เสร็จแล้ว',skipped:'ข้าม',rescheduled:'เลื่อน'}[a.status]||'ตามแผน')+'</span></div><div class="row-actions"><button data-status="'+a.id+'" title="เปลี่ยนสถานะ">สถานะ</button><button data-edit-activity="'+a.id+'">แก้ไข</button><button class="danger-link" data-delete-activity="'+a.id+'">ลบ</button></div></article>').join('');
    return '<div class="page-title"><div><p class="eyebrow">PLAN YOUR DAY</p><h1>ตารางชีวิต</h1><p class="muted">เพิ่มกิจกรรมตามเวลาจริง ระบบจะแจ้งเตือนเมื่อช่วงเวลาทับซ้อนกัน</p></div><div class="date-control"><input type="date" id="schedule-date" value="'+selectedDate+'"></div></div>'+
      card('กิจกรรมวันที่ '+fmtDate(selectedDate),'<div class="activity-list">'+(rows||'<div class="empty-state">ยังไม่มีกิจกรรมในวันนี้ ลองเพิ่มกิจกรรมแรกของคุณ</div>')+'</div><button class="primary-button" id="add-activity">＋ เพิ่มกิจกรรม</button>')+
      '<div id="activity-editor"></div>';
  }
  function activityForm(a={}) {
    return card(editingActivity?'แก้ไขกิจกรรม':'เพิ่มกิจกรรม','<form id="activity-form" class="form-grid">'+formField('ชื่อกิจกรรม','<input name="title" required maxlength="90" value="'+esc(a.title||'')+'" placeholder="เช่น ออกกำลังกาย">')+dateInput(a.date||selectedDate)+formField('เวลาเริ่ม','<input type="time" name="start" required value="'+esc(a.start||'19:20')+'">')+formField('เวลาสิ้นสุด','<input type="time" name="end" required value="'+esc(a.end||'20:10')+'">')+formField('หมวดหมู่','<select name="category">'+categoryOptions(a.category||'ชีวิตประจำวัน')+'</select>')+formField('สถานะ','<select name="status">'+[['planned','ตามแผน'],['completed','เสร็จแล้ว'],['skipped','ข้าม'],['rescheduled','เลื่อน']].map(([v,l])=>'<option value="'+v+'" '+((a.status||'planned')===v?'selected':'')+'>'+l+'</option>').join('')+'</select>')+formField('หมายเหตุ (ไม่บังคับ)','<input name="notes" maxlength="200" value="'+esc(a.notes||'')+'" placeholder="รายละเอียดเพิ่มเติม">')+'<div class="form-actions"><button class="primary-button">บันทึกกิจกรรม</button><button type="button" class="secondary-button" id="cancel-activity">ยกเลิก</button></div></form>');
  }
  function renderTime() {
    const logs = data.timeLogs.filter(x=>x.date===selectedDate).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    const total = D.sumTimeLogs(data.timeLogs,{start:selectedDate,end:selectedDate});
    return '<div class="page-title"><div><p class="eyebrow">ACTUAL TIME</p><h1>บันทึกเวลาที่ใช้จริง</h1><p class="muted">บันทึกเวลาที่ทำจริง แยกจากตารางที่วางแผนไว้</p></div><div class="date-control"><input type="date" id="time-date" value="'+selectedDate+'"></div></div>'+card('เพิ่มบันทึกเวลา','<form id="time-form" class="form-grid">'+dateInput(selectedDate)+formField('กิจกรรม','<input name="title" required maxlength="90" placeholder="เช่น ทำงาน / อ่านหนังสือ">')+formField('หมวดหมู่','<select name="category">'+categoryOptions('งาน')+'</select>')+formField('ระยะเวลา (นาที)','<input name="durationMinutes" type="number" min="1" max="1440" required placeholder="60">')+formField('หมายเหตุ','<input name="notes" maxlength="200" placeholder="ไม่บังคับ">')+'<div class="form-actions"><button class="primary-button">บันทึกเวลา</button></div></form>')+card('สรุปวันที่เลือก','<div class="summary-line"><span>เวลารวมที่บันทึก</span><b>'+fmtHours(total.minutes)+'</b></div><div class="summary-line"><span>จำนวนรายการ</span><b>'+total.count+'</b></div>')+card('รายการบันทึก',logs.length?logs.map(x=>'<div class="list-row"><div><b>'+esc(x.title)+'</b><small>'+esc(x.category)+' · '+esc(x.notes||'ไม่มีหมายเหตุ')+'</small></div><b>'+fmtHours(x.durationMinutes)+'</b><button class="text-button" data-edit-log="'+x.id+'">แก้ไข</button><button class="danger-link" data-delete-log="'+x.id+'">ลบ</button></div>').join(''):'<div class="empty-state">ยังไม่มีบันทึกเวลาสำหรับวันนี้</div>');
  }
  const exerciseLibrary = [
    {name:'วิดพื้นแบบพิงกำแพง',target:'อก แขน และหัวไหล่',level:'เริ่มต้น',sets:'2',reps:'8–12',rest:'60–90 วินาที',steps:'ยืนหันหน้าเข้ากำแพง วางมือระดับอก ก้าวเท้าถอยเล็กน้อย งอศอกพาลำตัวเข้าหากำแพง แล้วดันกลับ',caution:'เกร็งลำตัว ไม่แอ่นหลัง และหยุดหากเจ็บข้อมือหรือหัวไหล่'},
    {name:'สควอตแตะเก้าอี้',target:'ต้นขาและสะโพก',level:'เริ่มต้น',sets:'2',reps:'8–12',rest:'60–90 วินาที',steps:'ยืนหน้าเก้าอี้ วางเท้ากว้างประมาณหัวไหล่ ดันสะโพกไปด้านหลัง งอเข่าลงแตะเก้าอี้เบา ๆ แล้วลุกขึ้น',caution:'เข่าหันไปทิศเดียวกับปลายเท้า ไม่ฝืนช่วงการเคลื่อนไหว'},
    {name:'กลูตบริดจ์',target:'สะโพกและแกนกลางลำตัว',level:'เริ่มต้น',sets:'2',reps:'10–15',rest:'60 วินาที',steps:'นอนหงาย ชันเข่า วางเท้าราบกับพื้น เกร็งหน้าท้องและบีบก้น ยกสะโพกขึ้นจนลำตัวเป็นแนวเดียว แล้วลดลงช้า ๆ',caution:'ไม่แอ่นหลังส่วนล่างเพื่อยกให้สูงเกินไป'},
    {name:'เบิร์ดด็อก',target:'แกนกลางลำตัวและหลัง',level:'เริ่มต้น',sets:'2',reps:'6–10 ต่อข้าง',rest:'45–60 วินาที',steps:'ตั้งท่าคลาน ยกแขนข้างหนึ่งไปด้านหน้าและขาตรงข้ามไปด้านหลัง ค้างสั้น ๆ แล้วสลับข้าง',caution:'รักษาสะโพกให้นิ่ง ไม่บิดลำตัว'}
  ];
  function exerciseDiagram(item) {
    const name=String(item.exercise||'').toLowerCase();
    let pose='<circle cx="42" cy="20" r="8"/><path d="M42 29 L42 57 M42 37 L25 48 M42 37 L58 48 M42 57 L29 78 M42 57 L55 78"/>';
    if(/sit to stand|chair stand|ลุกขึ้นจากเก้าอี้|ลุกนั่งจากเก้าอี้/.test(name)) pose='<path d="M57 43 V78 M57 43 H78 V78 M57 58 H78"/><circle cx="29" cy="19" r="7"/><path d="M29 27 L38 48 L55 52 M38 48 L27 67 L18 78 M38 48 L49 64 L58 64 M34 36 L48 43"/>';
    else if(/squat|สควอต/.test(name)) pose='<circle cx="42" cy="16" r="8"/><path d="M42 25 L42 45 L27 55 L20 74 M42 45 L57 55 L64 74 M42 32 L25 40 M42 32 L59 40"/>';
    else if(/push|วิดพื้น|พิงกำแพง/.test(name)) pose='<circle cx="19" cy="43" r="7"/><path d="M27 46 L57 51 L72 70 M40 49 L35 70 M57 51 L65 32 L78 30 M40 49 L25 60"/>';
    else if(/bridge|บริดจ์/.test(name)) pose='<circle cx="16" cy="57" r="7"/><path d="M24 58 L42 38 L62 53 L73 73 M42 38 L48 67 M62 53 L67 73"/>';
    else if(/bird|เบิร์ด/.test(name)) pose='<circle cx="30" cy="30" r="7"/><path d="M37 36 L58 47 L75 40 M48 42 L30 57 L15 57 M58 47 L62 69 M58 47 L78 60"/>';
    return '<div class="exercise-visual" role="img" aria-label="ภาพแผนผังท่าฝึก '+esc(item.exercise)+'"><svg viewBox="0 0 90 90" aria-hidden="true"><path class="ground" d="M7 80 H83"/><g class="figure" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">'+pose+'</g></svg><span>ภาพแผนผังท่าฝึก</span></div>';
  }

  const exerciseMediaCache = new Map();
  function loadExerciseMedia(root=document) {
    root.querySelectorAll('[data-exercise-media],[data-coach-image]').forEach(async node=>{
      const kind=node.hasAttribute('data-coach-image')?'general':'exercise';
      const query=kind==='general'?node.dataset.coachImage:node.dataset.exerciseMedia;
      if(!query||node.dataset.loaded==='1') return;
      node.dataset.loaded='1';
      const cacheKey=kind+':'+query;
      try {
        let media=exerciseMediaCache.get(cacheKey);
        if(!media) {
          const response=await fetch('/api/exercise-media?q='+encodeURIComponent(query)+'&kind='+kind);
          if(!response.ok) throw new Error('media lookup failed');
          media=await response.json(); exerciseMediaCache.set(cacheKey,media);
        }
        if(!node.isConnected) return;
        const images=(media.images||[]).slice(0,2);
        const fallback=kind==='exercise'?exerciseDiagram({exercise:query})+'<p class="muted small-text">ยังไม่พบภาพถ่ายที่ตรงกัน · แสดงแผนผังท่าแทน</p>':'<p class="muted small-text">ยังไม่พบภาพที่ตรงกับเนื้อหานี้ จึงไม่แสดงภาพที่ไม่เกี่ยวข้อง</p>';
        node.innerHTML=(images.length?'<div class="exercise-photo-grid">'+images.map(img=>'<a href="'+esc(img.pageUrl)+'" target="_blank" rel="noopener noreferrer"><img loading="lazy" src="'+esc(img.thumbnail)+'" alt="'+esc(img.title)+'"><small>'+esc(img.title)+' · '+esc(img.license||'ตรวจสอบใบอนุญาตที่ต้นทาง')+'</small></a>').join('')+'</div>':fallback)+(media.youtubeSearchUrl?'<a class="exercise-video-link" href="'+esc(media.youtubeSearchUrl)+'" target="_blank" rel="noopener noreferrer">▶ ค้นหาวิดีโอสาธิตบน YouTube</a>':'')+(images.length?'<small class="media-source">ภาพจาก Wikimedia Commons · คลิกภาพเพื่อดูที่มาและใบอนุญาต</small>':'<small class="media-source">'+(kind==='exercise'?'แผนผังประกอบสร้างจากระบบ · ไม่มีภาพถ่ายที่ผ่านการตรวจความเกี่ยวข้อง':'ไม่มีภาพถ่ายที่ผ่านการตรวจความเกี่ยวข้อง')+'</small>');
      } catch { if(node.isConnected) node.innerHTML='<small class="media-source">โหลดภาพประกอบไม่สำเร็จ สามารถอ่านคำแนะนำได้ตามปกติ</small>'; }
    });
  }

  function renderEvidenceLinks(sources,label='แหล่งอ้างอิง') {
    if(!Array.isArray(sources)||!sources.length) return '';
    const links=sources.map(source=>'<li><a href="'+esc(source.url)+'" target="_blank" rel="noopener noreferrer">'+esc(source.title)+' ('+esc(source.year)+')</a> · '+esc(source.organization)+'<small>'+esc(source.evidenceType||'')+(source.limitations?' · ขอบเขต/ข้อจำกัด: '+esc(source.limitations):'')+'</small></li>').join('');
    return '<div class="evidence-links"><b>'+esc(label)+'</b><ul>'+links+'</ul></div>';
  }
  function renderEvidencePanel(plan) {
    const summary=plan?.evidenceSummary?'<p>'+esc(plan.evidenceSummary)+'</p>':'';
    const links=renderEvidenceLinks(plan?.evidence,'หลักฐานระดับการวางแผน');
    if(!summary&&!links) return '';
    const version=plan?.evidenceLibraryVersion?'<small>ฐานความรู้รุ่น '+esc(plan.evidenceLibraryVersion)+'</small>':'';
    return '<section class="evidence-panel"><b>ฐานความรู้ที่ใช้ประกอบแผน</b>'+version+summary+links+'<small>แหล่งอ้างอิงสนับสนุนหลักการหรือคำแนะนำตามขอบเขตที่ระบุ ไม่ได้ยืนยันว่าทุกท่าจะเหมาะกับทุกคน</small></section>';
  }
  function renderPlanTable(plan) {
    const evidencePanel=renderEvidencePanel(plan);
    if(plan.restDay) return '<div class="notice subtle">วันนี้เป็นวันพักหรือฟื้นตัว</div>'+evidencePanel;
    const routineSection=(title,items)=>Array.isArray(items)&&items.length?'<section class="notice subtle"><b>'+esc(title)+'</b><ol>'+items.map(item=>'<li><b>'+esc(item.exercise||item.title||'')+'</b> · '+esc(item.duration||'')+'<br><small>'+esc(item.instruction||'')+'</small></li>').join('')+'</ol></section>':'';
    const warmupMarkup=routineSection('วอร์มอัพก่อนฝึก',plan.warmup);
    const cooldownMarkup=routineSection('คูลดาวน์หลังฝึก',plan.cooldown);
    const rows=(plan.items||[]).map((item,i)=>{
      const details='<div class="plan-detail-layout">'+exerciseDiagram(item)+'<div class="exercise-instructions"><p><b>เหตุผลที่เลือก:</b> '+esc(item.rationale||'เลือกจากความเหมาะสมกับระดับและอุปกรณ์ที่ระบุ')+'</p><p><b>เตรียมท่า:</b> '+esc(item.setup||'จัดท่าให้มั่นคงและเคลื่อนไหวในช่วงที่ควบคุมได้')+'</p><p><b>ขั้นตอน:</b></p><ol>'+((item.steps||[]).map(step=>'<li>'+esc(step)+'</li>').join('')||'<li>'+esc(item.note||'ทำช้า ๆ และควบคุมการเคลื่อนไหว')+'</li>')+'</ol><p><b>การหายใจ:</b> '+esc(item.breathing||'หายใจต่อเนื่อง ไม่กลั้นหายใจ')+'</p><p><b>ข้อผิดพลาดที่พบบ่อย:</b> '+esc(item.commonMistakes||'อย่ารีบทำหรือฝืนช่วงการเคลื่อนไหว')+'</p><p><b>ข้อควรระวัง:</b> '+esc(item.caution||item.note||'หยุดทันทีหากเจ็บผิดปกติ')+'</p>'+renderEvidenceLinks(item.evidence,'หลักฐาน/คู่มือที่เกี่ยวข้องกับท่า')+'</div></div>';
      return '<tr><td class="plan-index">'+(i+1)+'</td><td><b>'+esc(item.exercise)+'</b><div class="exercise-media exercise-media-inline" data-exercise-media="'+esc(item.exercise)+'"><span class="muted small-text">กำลังโหลดภาพท่าฝึก…</span></div></td><td>'+esc(item.targetMuscles||'—')+'</td><td>'+esc(item.sets)+'</td><td>'+esc(item.reps)+'</td><td>'+esc(item.restSeconds)+' วินาที</td></tr><tr class="instruction-row"><td colspan="6"><details><summary>ดูเหตุผล วิธีทำ รูปภาพ และแหล่งอ้างอิง</summary>'+details+'</details></td></tr>';
    }).join('');
    return evidencePanel+warmupMarkup+'<div class="table-scroll"><table class="workout-plan-table"><thead><tr><th>ลำดับ</th><th>ท่าออกกำลังกาย</th><th>กล้ามเนื้อเป้าหมาย</th><th>เซ็ต</th><th>ครั้ง / เซ็ต</th><th>เวลาพัก</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+cooldownMarkup;
  }
  function renderCoachConversation() {
    const messages=(data.coachMessages||[]).slice(-8);
    if(!messages.length) return '<div class="coach-empty">เล่าว่าวันนี้หรือเมื่อวานทำอะไรไปบ้าง เช่น “เมื่อวานวิดพื้น 2 เซ็ต วันนี้รู้สึกตึงแขนเล็กน้อย” ผู้ช่วยจะนำไปเทียบกับประวัติการฝึกที่บันทึกไว้</div>';
    return messages.map(message=>{
      if(message.role==='user') return '<div class="coach-message user"><b>คุณ</b><p>'+esc(message.text)+'</p></div>';
      const result=message.result||{}, plan=result.hasPlan?result.plan:null;
      const topicMarkup=Array.isArray(result.topicLabels)&&result.topicLabels.length?'<div class="button-row">'+result.topicLabels.map(label=>'<span class="pill">'+esc(label)+'</span>').join('')+'</div>':'';
      const foodMarkup=Array.isArray(result.foodSuggestions)&&result.foodSuggestions.length?'<div class="notice subtle"><b>เมนูอาหารที่แนะนำ</b><ul>'+result.foodSuggestions.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul></div>':'';
      const nutritionMarkup=Array.isArray(result.nutritionAdvice)&&result.nutritionAdvice.length?'<div class="notice subtle"><b>คำแนะนำโภชนาการ</b><ul>'+result.nutritionAdvice.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul></div>':'';
      const planMarkup=plan?'<div class="ai-plan"><b>'+esc(plan.title||'แผนฝึก')+'</b><p>'+esc(plan.reason||'')+'</p>'+renderPlanTable(plan)+'<button type="button" class="secondary-button" data-apply-plan="'+(data.coachMessages||[]).indexOf(message)+'">ยืนยันใช้แผนนี้</button></div>':'';
      return '<div class="coach-message assistant"><b>Gemini · โค้ชออกกำลังกาย</b>'+topicMarkup+'<p>'+esc(result.reply||'')+'</p>'+(result.imageQuery?'<div class="coach-image-panel"><div class="muted small-text">ภาพประกอบคำตอบ</div><div class="exercise-media" data-coach-image="'+esc(result.imageQuery)+'"><span class="muted small-text">กำลังค้นหาภาพที่เกี่ยวข้อง…</span></div></div>':'')+foodMarkup+nutritionMarkup+renderEvidenceLinks(result.evidence,'แหล่งอ้างอิงประกอบคำตอบ')+planMarkup+'</div>';
    }).join('');
  }
  async function askWorkoutCoach(text) {
    const form=$('#coach-form'), submit=form.querySelector('button[type="submit"]');
    const prior=(data.coachMessages||[]).filter(message=>message.date===selectedDate).slice(-6).map(message=>({role:message.role==='user'?'user':'assistant',text:message.role==='user'?message.text:(message.result?.reply||'')}));
    const history=data.workouts.filter(item=>item.date<=selectedDate).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,12).map(item=>({date:item.date,exercise:item.exercise,sets:item.sets,reps:item.reps,effort:item.effort,notes:item.notes}));
    const recentMeasurements=data.measurements.filter(item=>item.date<=selectedDate).slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5).map(item=>({date:item.date,weight:item.weight,height:item.height,waist:item.waist,sleep:item.sleep,water:item.water,restingHeartRate:item.restingHeartRate,energy:item.energy,soreness:item.soreness,pain:item.pain}));
    const recentReadiness=(data.readinessLogs||[]).filter(item=>item.date<=selectedDate).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,7).map(item=>({date:item.date,sleep:item.sleep,daytimeRestMinutes:item.daytimeRestMinutes,trainingMinutes:item.trainingMinutes,energy:item.energy,soreness:item.soreness,stress:item.stress,pain:item.pain}));
    const nutritionStart=new Date(selectedDate+'T12:00:00');nutritionStart.setDate(nutritionStart.getDate()-6);const nutritionStartDate=nutritionStart.toISOString().slice(0,10);
    const recentNutrition=(data.meals||[]).filter(item=>item.date>=nutritionStartDate&&item.date<=selectedDate).sort((a,b)=>b.date.localeCompare(a.date)||String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,20).map(item=>({date:item.date,meal:item.meal,title:item.title,serving:item.serving,calories:item.calories,protein:item.protein,carbs:item.carbs,fat:item.fat,source:item.source}));
    const shareWithGemini=data.trainingProfile?.shareWithGemini!==false,shareNutritionWithGemini=data.trainingProfile?.shareNutritionWithGemini===true;
    const payload={date:selectedDate,message:text||'จากประวัติที่บันทึกไว้ ช่วยประเมินว่าควรฝึกหรือพักวันนี้',conversation:prior,workouts:history,trainingProfile:shareWithGemini?(data.trainingProfile||{}):{},bodyHistory:shareWithGemini?recentMeasurements:[],readinessHistory:shareWithGemini?recentReadiness:[],nutritionHistory:shareNutritionWithGemini?recentNutrition:[],nutritionTargets:shareNutritionWithGemini?(data.targets||{}):{},existingPlan:(data.workoutPlans||[]).filter(plan=>plan.date===selectedDate).slice(-1)[0]||null};
    if(text){data.coachMessages.push({role:'user',text,date:selectedDate,createdAt:new Date().toISOString()});data.coachMessages=data.coachMessages.slice(-16);renderCoachMessagesOnly();}
    submit.disabled=true;submit.textContent='กำลังคิดแผน…';
    recordCoachRequest(); renderCoachQuotaOnly();
    try {
      const {data:sessionData}=await window.LHPAuth.getClient().auth.getSession();
      if(!sessionData?.session?.access_token) throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
      const requestController=new AbortController();
      const requestTimer=setTimeout(()=>requestController.abort(),125000);
      let response;
      try { response=await fetch('/api/workout-coach',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+sessionData.session.access_token},body:JSON.stringify(payload),signal:requestController.signal}); }
      catch(error) { if(error?.name==='AbortError') throw new Error('ระบบใช้เวลาคิดนานเกินกำหนด กรุณาลองส่งอีกครั้ง'); throw error; }
      finally { clearTimeout(requestTimer); }
      const body=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(body.error||'เชื่อมต่อผู้ช่วยไม่สำเร็จ');
      if(body.hasPlan&&(!body.plan||!Array.isArray(body.plan.items)||(!body.plan.restDay&&!body.plan.items.length))) throw new Error('AI ส่งแผนมาไม่ครบ จึงยังสร้างตารางไม่ได้ กรุณาลองขอแผนอีกครั้ง');
      data.coachMessages.push({role:'assistant',result:body,date:selectedDate,createdAt:new Date().toISOString()});
      data.coachMessages=data.coachMessages.slice(-16);
      save('ได้รับคำแนะนำจาก Gemini แล้ว');
    } catch(error) {
      data.coachMessages.push({role:'assistant',result:{reply:'ยังเชื่อมต่อ Gemini ไม่สำเร็จ: '+error.message,hasPlan:false},date:selectedDate,createdAt:new Date().toISOString()});
      data.coachMessages=data.coachMessages.slice(-16);
      save('ส่งข้อความไม่สำเร็จ');
    } finally {
      const current=$('#coach-form button[type="submit"]');
      if(current){current.disabled=false;current.textContent='ส่งข้อความ';}
    }
  }
  function renderCoachMessagesOnly(){const target=$('.coach-conversation');if(target){target.innerHTML=renderCoachConversation();loadExerciseMedia(target);}}
  function clearCoachHistory() {
    if (!(data.coachMessages || []).length) {
      alert('ไม่มีประวัติแชทให้ล้าง');
      return;
    }
    if (!confirm('ต้องการล้างประวัติแชท AI ทั้งหมดใช่ไหม?\n\nการล้างนี้จะไม่ลบแผนฝึกที่ยืนยันแล้ว ประวัติการออกกำลังกาย หรือข้อมูลสุขภาพอื่น ๆ')) return;
    data.coachMessages = [];
    save('ล้างประวัติแชท AI แล้ว');
  }

  function applyWorkoutPlan(index) {
    const message=data.coachMessages[index], plan=message?.result?.plan;
    if(!plan)return;
    if(!confirm('ยืนยันนำแผนนี้ไปใช้กับตารางฝึกวันที่ '+fmtDate(plan.date||selectedDate)+' หรือไม่?'))return;
    data.workoutPlans=data.workoutPlans||[];
    const saved={...plan,id:uid(),date:plan.date||selectedDate,acceptedAt:new Date().toISOString()};
    data.workoutPlans=data.workoutPlans.filter(item=>item.date!==saved.date);
    data.workoutPlans.push(saved);
    save('เพิ่มแผนฝึกลงในเว็บไซต์แล้ว');
  }

  function renderAiPlanWorkspace() {
    const messages=(data.coachMessages||[]).map((message,index)=>({message,index})).filter(x=>x.message.role==='assistant'&&x.message.result?.hasPlan&&x.message.result?.plan);
    const latest=messages[messages.length-1], accepted=(data.workoutPlans||[]).find(item=>item.date===selectedDate);
    const pending=latest&&latest.message.result.plan.date===selectedDate&&(!accepted||accepted.acceptedAt!==latest.message.createdAt);
    let html='<section class="ai-plan-workspace"><p class="eyebrow">AI WORKOUT BUILDER</p><h2>ตารางฝึกจาก AI</h2><p class="muted small-text">พื้นที่แยกสำหรับตรวจสอบและนำแผนจาก Gemini ไปบันทึกในตารางฝึก</p>';
    if(pending){const p=latest.message.result.plan;html+='<div class="ai-workspace-card"><div class="workspace-status">แผนใหม่ · ยังไม่บันทึก</div><h3>'+esc(p.title||'แผนฝึก')+'</h3><p>'+esc(p.reason||'')+'</p>'+renderPlanTable(p)+'<button type="button" class="primary-button" data-apply-plan="'+latest.index+'">ยืนยันและใส่ตารางฝึก</button></div>';}
    else if(accepted){html+='<div class="ai-workspace-card"><div class="workspace-status saved">บันทึกในตารางแล้ว</div><h3>'+esc(accepted.title||'แผนฝึก')+'</h3><p>'+esc(accepted.reason||'')+'</p>'+renderPlanTable(accepted)+'</div>';}
    else html+='<div class="ai-workspace-empty">เมื่อ Gemini สร้างแผนฝึกและส่งกลับมา ตารางจะปรากฏที่ส่วนนี้โดยอัตโนมัติ จากนั้นกดยืนยันเพื่อบันทึกแผน</div>';
    return html+'</section>';
  }
  function renderExercise() {
    const sessions=data.workouts.filter(x=>x.date===selectedDate).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    const activePlan=(data.workoutPlans||[]).find(item=>item.date===selectedDate);
    const planCard=activePlan?card('แผนฝึกที่ยืนยันแล้ว','<p><b>'+esc(activePlan.title)+'</b></p><p class="muted small-text">'+esc(activePlan.reason||'')+'</p>'+renderPlanTable(activePlan)+'<p class="muted small-text">ยืนยันเมื่อ '+new Date(activePlan.acceptedAt).toLocaleString('th-TH')+'</p>'):'';
    const coach=card('โค้ชออกกำลังกาย AI','<p class="muted small-text">คุยภาษาไทยได้ตามปกติ เล่าการฝึก ความล้า หรือถามเรื่องท่าและการพัก โค้ชจะพิจารณาประวัติที่บันทึกในเว็บไซต์และเสนอแผนให้คุณยืนยันก่อนใช้งาน</p>'+coachQuotaMarkup()+'<div class="coach-conversation">'+renderCoachConversation()+'</div><form id="coach-form" class="coach-form"><textarea id="coach-input" name="message" rows="3" maxlength="1200" placeholder="เช่น เมื่อวานวิดพื้น 2 เซ็ต วันนี้รู้สึกตึงแขนเล็กน้อย ควรฝึกอะไรดี?"></textarea><div class="button-row"><button class="primary-button" type="submit">ส่งข้อความ</button><button class="secondary-button" type="button" id="coach-history">วิเคราะห์จากประวัติที่บันทึก</button><button class="text-button" type="button" id="coach-clear" title="ล้างเฉพาะประวัติข้อความแชท ไม่ลบแผนฝึกหรือบันทึกการออกกำลังกาย">ล้างประวัติแชท</button></div></form><p class="muted small-text">ใช้ Gemini API Free Tier ผ่านเซิร์ฟเวอร์ เมื่อเปิดอนุญาตในโปรไฟล์ จะส่งข้อมูลพื้นฐานการฝึก สถานที่และอุปกรณ์ ประวัติร่างกาย/ความพร้อม บันทึกอาหารและเป้าหมายโภชนาการล่าสุดเฉพาะเมื่อเปิดอนุญาตแยกต่างหาก ประวัติฝึกที่เกี่ยวข้อง และข้อความที่คุณส่ง</p>','coach-panel');
    return '<div class="page-title"><div><p class="eyebrow">MOVE & RECOVER</p><h1>ออกกำลังกาย</h1><p class="muted">บันทึกผลและใช้ผู้ช่วยวางแผนจากสิ่งที่ทำจริง</p></div><div class="date-control"><input type="date" id="exercise-date" value="'+selectedDate+'"></div></div>'+
      coach+renderAiPlanWorkspace()+planCard+
      card('คลังท่าฝึกพื้นฐาน',exerciseLibrary.map((x,i)=>'<details class="exercise-item"><summary><span><b>'+x.name+'</b><small>'+x.target+' · '+x.level+'</small></span><span class="pill">'+x.sets+' เซ็ต · '+x.reps+'</span></summary><p>'+x.steps+'</p><p class="muted small-text">ข้อควรระวัง: '+x.caution+'</p><button data-log-exercise="'+i+'" class="secondary-button">บันทึกการฝึกท่านี้</button></details>').join(''))+
      card('บันทึกผลวันนี้',sessions.length?sessions.map(x=>'<div class="list-row"><div><b>'+esc(x.exercise)+'</b><small>'+x.sets+' เซ็ต · '+x.reps+' ครั้ง/เซ็ต · พัก '+x.rest+' วินาที</small>'+(x.notes?'<small>'+esc(x.notes)+'</small>':'')+'</div><button class="danger-link" data-delete-workout="'+x.id+'">ลบ</button></div>').join(''):'<div class="empty-state">ยังไม่มีบันทึกการฝึกในวันนี้</div>')+
      '<div id="exercise-editor"></div><div class="notice subtle">หากเจ็บแปลบ เวียนศีรษะ เจ็บข้อ หรือมีอาการผิดปกติ ให้หยุดฝึกทันที การบันทึกนี้ไม่ใช่การวินิจฉัยหรือแผนรักษา</div>';
  }
  function workoutForm(index) {
    const ex=exerciseLibrary[index];
    return card('บันทึก '+ex.name,'<form id="workout-form" class="form-grid">'+dateInput(selectedDate)+formField('จำนวนเซ็ต','<input type="number" name="sets" min="1" max="20" value="'+ex.sets+'" required>')+formField('จำนวนครั้งต่อเซ็ต','<input name="reps" required value="'+esc(ex.reps)+'">')+formField('เวลาพัก (วินาที)','<input type="number" name="rest" min="0" max="600" value="60">')+formField('ความรู้สึกหลังฝึก','<select name="effort"><option>สบาย</option><option>พอดี</option><option>หนัก</option><option>เหนื่อยมาก</option></select>')+formField('หมายเหตุ (ไม่บังคับ)','<input name="notes" maxlength="200" placeholder="เช่น ทำได้ไม่ครบ / รู้สึกตึง">')+'<div class="form-actions"><button class="primary-button">บันทึกผล</button><button type="button" class="secondary-button" id="cancel-exercise">ยกเลิก</button></div></form>');
  }
  function renderNutrition() {
    const totals=D.sumNutrition(data.meals,selectedDate), meals=data.meals.filter(x=>x.date===selectedDate).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    const macros=[['พลังงาน','calories','kcal'],['โปรตีน','protein','g'],['คาร์โบไฮเดรต','carbs','g'],['ไขมัน','fat','g']];
    return '<div class="page-title"><div><p class="eyebrow">EAT & NOURISH</p><h1>โภชนาการ</h1><p class="muted">บันทึกอาหารและปริมาณที่รับประทาน ตัวเลขเป็นค่าประมาณตามข้อมูลที่กรอก</p></div><div class="date-control"><input type="date" id="nutrition-date" value="'+selectedDate+'"></div></div>'+
      '<div class="stats-grid">'+macros.map(([label,key,unit])=>stat(label,Math.round(totals[key])+' '+unit,data.targets[key]?'เป้าหมาย '+data.targets[key]+' '+unit:'ยังไม่ได้ตั้งเป้าหมาย')).join('')+'</div>'+
      card('เพิ่มอาหารที่รับประทาน','<form id="meal-form" class="form-grid">'+dateInput(selectedDate)+formField('ชื่ออาหาร','<input name="title" required maxlength="100" placeholder="เช่น ข้าวไข่เจียว 1 จาน">')+formField('มื้ออาหาร','<select name="meal"><option>เช้า</option><option>กลางวัน</option><option>เย็น</option><option>ของว่าง</option></select>')+formField('ปริมาณ / หน่วยบริโภค','<input name="serving" maxlength="60" placeholder="เช่น 1 จาน / 2 ฟอง">')+formField('พลังงาน (kcal)','<input type="number" name="calories" min="0" step="1" value="0">')+formField('โปรตีน (g)','<input type="number" name="protein" min="0" step=".1" value="0">')+formField('คาร์โบไฮเดรต (g)','<input type="number" name="carbs" min="0" step=".1" value="0">')+formField('ไขมัน (g)','<input type="number" name="fat" min="0" step=".1" value="0">')+formField('แหล่งข้อมูล','<select name="source"><option>ผู้ใช้กรอกเอง</option><option>ฉลากโภชนาการ</option><option>ค่าประมาณ</option></select>')+'<div class="form-actions"><button class="primary-button">บันทึกอาหาร</button></div></form>')+
      card('รายการอาหาร',meals.length?meals.map(x=>'<div class="list-row"><div><b>'+esc(x.title)+'</b><small>'+esc(x.meal)+' · '+esc(x.serving||'ไม่ระบุปริมาณ')+' · '+esc(x.source)+'</small><small>'+x.calories+' kcal · โปรตีน '+x.protein+' g · คาร์บ '+x.carbs+' g · ไขมัน '+x.fat+' g</small></div><button class="text-button" data-edit-meal="'+x.id+'">แก้ไข</button><button class="danger-link" data-delete-meal="'+x.id+'">ลบ</button></div>').join(''):'<div class="empty-state">ยังไม่มีรายการอาหารวันนี้</div>');
  }
  function renderBody() {
    const list=data.measurements.slice().sort((a,b)=>b.date.localeCompare(a.date));
    const latest=list[0], profile=data.trainingProfile||{};
    const profileForm='<form id="training-profile-form" class="form-grid">'+
      formField('อายุ (ปี)','<input type="number" name="age" min="13" max="100" value="'+esc(profile.age??'')+'">')+
      formField('เพศ (ไม่บังคับ)','<select name="sex"><option value="">ไม่ระบุ</option><option value="ชาย" '+(profile.sex==='ชาย'?'selected':'')+'>ชาย</option><option value="หญิง" '+(profile.sex==='หญิง'?'selected':'')+'>หญิง</option><option value="อื่น ๆ" '+(profile.sex==='อื่น ๆ'?'selected':'')+'>อื่น ๆ</option></select>')+
      formField('เป้าหมายหลัก','<select name="goal">'+['เพิ่มกล้ามเนื้อและสร้างรูปร่าง','เพิ่มความแข็งแรง','เพิ่มความฟิตและความทนทาน','ลดไขมัน','รักษาสุขภาพและความสม่ำเสมอ'].map(x=>'<option '+(profile.goal===x?'selected':'')+'>'+x+'</option>').join('')+'</select>')+
      formField('ประสบการณ์ฝึก','<select name="experience">'+['มือใหม่','ฝึกมาบ้างแล้ว','ระดับกลาง','มีประสบการณ์มาก'].map(x=>'<option '+(profile.experience===x?'selected':'')+'>'+x+'</option>').join('')+'</select>')+
      formField('สถานที่ฝึก','<select name="trainingLocation"><option value="unknown" '+((profile.trainingLocation||'unknown')==='unknown'?'selected':'')+'>ยังไม่ระบุ</option><option value="home" '+(profile.trainingLocation==='home'?'selected':'')+'>บ้าน / คอนโด</option><option value="gym" '+(profile.trainingLocation==='gym'?'selected':'')+'>ฟิตเนส / ยิม</option><option value="outdoor" '+(profile.trainingLocation==='outdoor'?'selected':'')+'>กลางแจ้ง / สวนสาธารณะ</option><option value="work" '+(profile.trainingLocation==='work'?'selected':'')+'>ที่ทำงาน</option><option value="other" '+(profile.trainingLocation==='other'?'selected':'')+'>สถานที่อื่น</option></select>')+
      formField('รายละเอียดสถานที่ (ไม่บังคับ)','<input name="trainingLocationDetails" maxlength="160" value="'+esc(profile.trainingLocationDetails||'')+'" placeholder="เช่น ห้องนอน พื้นที่ส่วนกลาง หรือสาขาฟิตเนส">')+
      formField('สถานะอุปกรณ์','<select name="equipmentStatus"><option value="none" '+((profile.equipmentStatus||(profile.equipment==='ไม่มีอุปกรณ์'?'none':'known'))==='none'?'selected':'')+'>ไม่มีอุปกรณ์</option><option value="known" '+((profile.equipmentStatus||(profile.equipment==='ไม่มีอุปกรณ์'?'none':'known'))==='known'?'selected':'')+'>มี และระบุชนิดได้</option><option value="unknown" '+(profile.equipmentStatus==='unknown'?'selected':'')+'>มี แต่ยังไม่ทราบชนิด</option></select>')+
      formField('ชนิดอุปกรณ์ที่มี (ถ้าทราบ)','<textarea name="equipmentDetails" maxlength="300" rows="2" placeholder="เช่น ดัมเบล 2 ลูก ยางยืด เสื่อโยคะ ลู่วิ่ง">'+esc(profile.equipmentDetails||(profile.equipment&&profile.equipment!=='ไม่มีอุปกรณ์'?profile.equipment:'') )+'</textarea>')+
      formField('วันที่สะดวกฝึกต่อสัปดาห์','<input type="number" name="daysPerWeek" min="1" max="7" value="'+esc(profile.daysPerWeek??3)+'">')+
      formField('เวลาฝึกต่อครั้ง (นาที)','<input type="number" name="sessionMinutes" min="10" max="180" value="'+esc(profile.sessionMinutes??40)+'">')+
      formField('ข้อจำกัดหรืออาการที่ควรระวัง (ไม่บังคับ)','<textarea name="limitations" maxlength="500" rows="2" placeholder="เช่น เจ็บข้อมือเมื่อวิดพื้น หรือไม่มี">'+esc(profile.limitations||'')+'</textarea>')+
      formField('ความชอบในการฝึก (ไม่บังคับ)','<textarea name="preferences" maxlength="500" rows="2" placeholder="เช่น ชอบฝึกที่บ้าน ไม่ชอบกระโดด">'+esc(profile.preferences||'')+'</textarea>')+
      '<label class="check-field"><input type="checkbox" name="shareWithGemini" '+(profile.shareWithGemini!==false?'checked':'')+'> อนุญาตให้ส่งโปรไฟล์ สถานที่/อุปกรณ์ และประวัติร่างกาย/ความพร้อมที่จำเป็นไปให้ Gemini เพื่อช่วยวางแผนฝึก</label> '+
      '<label class="check-field"><input type="checkbox" name="shareNutritionWithGemini" '+(profile.shareNutritionWithGemini===true?'checked':'')+'> อนุญาตให้ส่งบันทึกอาหาร 7 วันล่าสุดและเป้าหมายโภชนาการให้ Gemini เพื่อวิเคราะห์และแนะนำอาหาร (ปิดไว้จนกว่าจะเปิดเอง)</label> '+
      '<div class="form-actions"><button class="primary-button">บันทึกข้อมูลโปรไฟล์การฝึก</button></div></form>';
    const measurementForm='<form id="body-form" class="form-grid">'+dateInput(selectedDate)+formField('น้ำหนัก (kg)','<input type="number" name="weight" min=".1" max="500" step=".1" required>')+formField('ส่วนสูง (cm)','<input type="number" name="height" min="30" max="250" step=".1">')+formField('รอบเอว (cm)','<input type="number" name="waist" min="1" max="300" step=".1">')+formField('เวลานอนเมื่อคืน (ชั่วโมง)','<input type="number" name="sleep" min="0" max="24" step=".1">')+formField('ชีพจรขณะพัก (ครั้ง/นาที · ไม่บังคับ)','<input type="number" name="restingHeartRate" min="30" max="220">')+formField('พลังงานวันนี้ (1–5)','<select name="energy"><option value="">ไม่ระบุ</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select>')+formField('ความล้าของกล้ามเนื้อ (1–5)','<select name="soreness"><option value="">ไม่ระบุ</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select>')+formField('อาการเจ็บหรือไม่สบาย (ไม่บังคับ)','<input name="pain" maxlength="240" placeholder="เช่น ไม่มี / เจ็บเข่าซ้ายเล็กน้อย">')+formField('น้ำดื่ม (ลิตร)','<input type="number" name="water" min="0" max="20" step=".1">')+formField('หมายเหตุ','<input name="notes" maxlength="300" placeholder="ไม่บังคับ">')+'<div class="form-actions"><button class="primary-button">บันทึกประวัติร่างกาย</button></div></form>';
    const readinessList=(data.readinessLogs||[]).slice().sort((a,b)=>b.date.localeCompare(a.date));
    const readinessForm='<form id="readiness-form" class="form-grid">'+dateInput(selectedDate)+
      formField('เวลานอนเมื่อคืน (ชั่วโมง)','<input type="number" name="sleep" min="0" max="24" step=".1" placeholder="เช่น 7.5">')+
      formField('เวลาพักระหว่างวัน (นาที)','<input type="number" name="daytimeRestMinutes" min="0" max="1440" step="5" placeholder="เช่น 30">')+
      formField('เวลาออกกำลังกายรวมวันนี้ (นาที)','<input type="number" name="trainingMinutes" min="0" max="600" step="5" placeholder="เช่น 45">')+
      formField('พลังงานวันนี้ (1–5)','<select name="energy"><option value="">ไม่ระบุ</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select>')+
      formField('ความล้ากล้ามเนื้อ (1–5)','<select name="soreness"><option value="">ไม่ระบุ</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select>')+
      formField('ความเครียด (1–5)','<select name="stress"><option value="">ไม่ระบุ</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select>')+
      formField('อาการเจ็บ / ไม่สบาย','<input name="pain" maxlength="240" placeholder="เช่น ไม่มี หรือเจ็บหัวไหล่">')+
      formField('หมายเหตุ','<input name="notes" maxlength="300" placeholder="เช่น วันนี้เดินเยอะ รู้สึกเพลีย">')+
      '<div class="form-actions"><button class="primary-button">บันทึกข้อมูลประจำวัน</button></div></form>';
    return '<div class="page-title"><div><p class="eyebrow">BODY & RECOVERY</p><h1>ข้อมูลร่างกายและโปรไฟล์การฝึก</h1><p class="muted">ข้อมูลพื้นฐานและประวัติรายวันที่ใช้ประกอบการวางแผนฝึก</p></div></div>'+
      card('โปรไฟล์การฝึก (แก้ไขได้)', '<p class="muted small-text">ข้อมูลพื้นฐานที่เปลี่ยนไม่บ่อย ใช้กำหนดเป้าหมายและข้อจำกัดในการออกแบบโปรแกรม</p>'+profileForm)+
      card('บันทึกข้อมูลร่างกายและความพร้อมรายวัน', '<p class="muted small-text">บันทึกตามวันที่จริงเพื่อให้เห็นแนวโน้มและประเมินการฟื้นตัว ข้อมูลที่ไม่สะดวกกรอกสามารถเว้นว่างได้</p>'+measurementForm)+
      card('บันทึกการฝึกและการพักรายวัน','<p class="muted small-text">บันทึกเวลาฝึก เวลาพักระหว่างวัน การนอน และความพร้อม เพื่อให้โค้ชประเมินการฟื้นตัวได้ดีขึ้น</p>'+readinessForm)+
      card('ประวัติการฝึกและการพัก',readinessList.length?readinessList.map(x=>'<article class="history-entry"><div class="list-row"><div><b>'+fmtDate(x.date)+'</b><small>'+(x.trainingMinutes!=null?'ออกกำลังกาย '+x.trainingMinutes+' นาที · ':'')+(x.daytimeRestMinutes!=null?'พักระหว่างวัน '+x.daytimeRestMinutes+' นาที · ':'')+(x.sleep!=null?'นอน '+x.sleep+' ชม.':'')+'</small><small>'+(x.energy?'พลังงาน '+x.energy+'/5 · ':'')+(x.soreness?'ล้า '+x.soreness+'/5 · ':'')+(x.stress?'เครียด '+x.stress+'/5':'')+(x.pain?' · อาการ: '+esc(x.pain):'')+'</small>'+(x.notes?'<small>'+esc(x.notes)+'</small>':'')+'</div><div class="row-actions"><button class="text-button" data-edit-readiness="'+x.id+'">แก้ไข</button><button class="danger-link" data-delete-readiness="'+x.id+'">ลบ</button></div></div></article>').join(''):'<div class="empty-state">ยังไม่มีประวัติการฝึกและการพัก</div>')+
      card('ประวัติย้อนหลัง',list.length?list.map(x=>'<article class="history-entry"><div class="list-row"><div><b>'+fmtDate(x.date)+' · '+x.weight+' kg</b><small>'+(x.height?'ส่วนสูง '+x.height+' cm':'')+(x.waist?' · รอบเอว '+x.waist+' cm':'')+(x.sleep?' · นอน '+x.sleep+' ชม.':'')+(x.restingHeartRate?' · ชีพจรพัก '+x.restingHeartRate:'')+'</small><small>'+(x.energy?'พลังงาน '+x.energy+'/5 · ':'')+(x.soreness?'ล้า '+x.soreness+'/5 · ':'')+(x.pain?'อาการ: '+esc(x.pain):'')+'</small>'+(x.notes?'<small>'+esc(x.notes)+'</small>':'')+'</div><div class="row-actions"><button class="text-button" data-edit-measurement="'+x.id+'">แก้ไข</button><button class="danger-link" data-delete-measurement="'+x.id+'">ลบ</button></div></div></article>').join(''):'<div class="empty-state">ยังไม่มีข้อมูลร่างกาย</div>')+
      (latest&&latest.height?'<div class="notice subtle">BMI ล่าสุด '+D.bmi(latest.weight,latest.height).toFixed(1)+' · เป็นเพียงตัวชี้วัดคัดกรอง ไม่ได้บอกมวลกล้ามเนื้อหรือวินิจฉัยสุขภาพ</div>':'');
  }
  function renderReports() {
    const range=D.dateRange(selectedDate,reportPeriod), time=D.sumTimeLogs(data.timeLogs,range), foods=data.meals.filter(x=>D.inRange(x.date,range));
    const totalCalories=foods.reduce((s,x)=>s+(Number(x.calories)||0),0), byCategory=Object.entries(time.byCategory).sort((a,b)=>b[1]-a[1]);
    const max=Math.max(1,...byCategory.map(x=>x[1]));
    return '<div class="page-title"><div><p class="eyebrow">YOUR TRENDS</p><h1>รายงาน</h1><p class="muted">ช่วงข้อมูล '+fmtDate(range.start)+' ถึง '+fmtDate(range.end)+'</p></div><div class="date-control"><input type="date" id="report-date" value="'+selectedDate+'"></div></div>'+
      '<div class="segmented">'+[['week','สัปดาห์'],['month','เดือน'],['year','ปี']].map(([v,l])=>'<button class="'+(reportPeriod===v?'active':'')+'" data-period="'+v+'">'+l+'</button>').join('')+'</div>'+
      '<div class="stats-grid">'+stat('เวลาที่บันทึก',fmtHours(time.minutes),time.count+' รายการ')+stat('อาหารที่บันทึก',foods.length+' รายการ',new Set(foods.map(x=>x.date)).size+' วันที่มีข้อมูล')+stat('พลังงานรวม',Math.round(totalCalories)+' kcal','เฉพาะรายการที่บันทึก')+stat('การฝึก',data.workouts.filter(x=>D.inRange(x.date,range)).length+' ครั้ง','ในช่วงที่เลือก')+'</div>'+
      card('เวลาที่ใช้แยกตามหมวดหมู่',byCategory.length?byCategory.map(([name,value])=>'<div class="bar-row"><div><span>'+esc(name)+'</span><b>'+fmtHours(value)+'</b></div><div class="progress"><i style="width:'+(value/max*100)+'%"></i></div></div>').join(''):'<div class="empty-state">ยังไม่มีข้อมูลเวลาในช่วงนี้</div>')+
      card('โภชนาการในช่วงที่เลือก','<div class="summary-line"><span>พลังงานรวม</span><b>'+Math.round(totalCalories)+' kcal</b></div><div class="summary-line"><span>โปรตีนรวม</span><b>'+Math.round(foods.reduce((s,x)=>s+(Number(x.protein)||0),0))+' g</b></div><div class="summary-line"><span>จำนวนวันที่มีข้อมูลอาหาร</span><b>'+new Set(foods.map(x=>x.date)).size+' วัน</b></div><p class="muted small-text">รายงานนี้รวมเฉพาะรายการที่มีการบันทึก ไม่ถือว่าวันที่ไม่มีข้อมูลเป็นศูนย์</p>');
  }
  function renderAccount() {
    const user=window.LHPAuth.getUser()||{},profile=window.LHPAuth.getProfile()||{};
    const measurements=(data.measurements||[]).slice().sort((a,b)=>b.date.localeCompare(a.date));
    const latest=measurements[0];
    const created=user.created_at?new Date(user.created_at).toLocaleDateString('th-TH',{dateStyle:'long'}):'ไม่พบข้อมูล';
    const workouts=(data.workouts||[]).length, meals=(data.meals||[]).length, activities=(data.activities||[]).length;
    const historyRows=measurements.slice(0,5).map(x=>'<tr><td>'+fmtDate(x.date)+'</td><td>'+esc(x.weight)+' kg</td><td>'+(x.height?esc(x.height)+' cm':'—')+'</td><td>'+(x.waist?esc(x.waist)+' cm':'—')+'</td></tr>').join('');
    return '<div class="page-title"><div><p class="eyebrow">YOUR ACCOUNT</p><h1>บัญชีของฉัน</h1><p class="muted">จัดการโปรไฟล์ ความปลอดภัย และดูประวัติข้อมูลของบัญชีนี้</p></div></div>'+
      '<div class="stats-grid account-stats">'+stat('ข้อมูลร่างกาย',measurements.length+' รายการ',latest?'ล่าสุด '+fmtDate(latest.date):'ยังไม่มีข้อมูล')+stat('ประวัติการฝึก',workouts+' ครั้ง','บันทึกการออกกำลังกาย')+stat('อาหารที่บันทึก',meals+' รายการ','ข้อมูลโภชนาการของคุณ')+stat('กิจกรรมชีวิต',activities+' รายการ','ตารางและกิจกรรมที่บันทึก')+'</div>'+
      card('โปรไฟล์บัญชี','<div class="account-identity"><div class="account-avatar">'+esc((profile.display_name||user.email||'U').trim().slice(0,1).toUpperCase())+'</div><div><b>'+esc(profile.display_name||'ยังไม่ได้ตั้งชื่อ')+'</b><small>'+esc(user.email||'')+'</small><small>สมาชิกตั้งแต่ '+created+' · '+(profile.role==='admin'?'ผู้ดูแลระบบ':'สมาชิก')+'</small></div></div><form id="account-profile-form" class="form-grid">'+formField('ชื่อที่แสดง','<input name="display_name" minlength="2" maxlength="60" required value="'+esc(profile.display_name||'')+'">')+'<div class="form-actions"><button class="primary-button">บันทึกชื่อโปรไฟล์</button></div></form><p class="muted small-text">อีเมลนี้ใช้เข้าสู่ระบบ หากต้องการเปลี่ยนอีเมลจะต้องมีขั้นตอนยืนยันแยกต่างหาก</p>')+
      (profile.role==='admin'?card('จัดการสมาชิกและโควต้า Gemini','<p class="muted small-text">กำหนดโควต้ารายวันและรายเดือน เปิดหรือปิดการใช้งาน และดูจำนวนคำขอของสมาชิกแต่ละบัญชี</p><button type="button" class="primary-button" data-open-admin>เปิดหน้าจัดการสมาชิก</button>'):'')+
      card('ความปลอดภัยและรหัสผ่าน','<form id="account-password-form" class="form-grid">'+formField('รหัสผ่านปัจจุบัน','<input type="password" name="current_password" autocomplete="current-password" required minlength="8">')+formField('รหัสผ่านใหม่','<input type="password" name="new_password" autocomplete="new-password" required minlength="8" maxlength="128">')+formField('ยืนยันรหัสผ่านใหม่','<input type="password" name="confirm_password" autocomplete="new-password" required minlength="8" maxlength="128">')+'<div class="form-actions"><button class="primary-button">เปลี่ยนรหัสผ่าน</button></div></form><p class="muted small-text">ต้องยืนยันรหัสผ่านปัจจุบันก่อนบันทึกรหัสผ่านใหม่</p>')+
      card('ประวัติข้อมูลร่างกาย',latest?'<p class="muted small-text">ค่าล่าสุด: น้ำหนัก '+esc(latest.weight)+' kg'+(latest.height?' · ส่วนสูง '+esc(latest.height)+' cm':'')+'</p><div class="table-wrap"><table><thead><tr><th>วันที่</th><th>น้ำหนัก</th><th>ส่วนสูง</th><th>รอบเอว</th></tr></thead><tbody>'+historyRows+'</tbody></table></div><button class="secondary-button" type="button" data-go="body">ดูและแก้ไขข้อมูลร่างกายทั้งหมด</button>':'<p>ยังไม่มีประวัติข้อมูลร่างกาย เริ่มบันทึกน้ำหนัก ส่วนสูง และข้อมูลที่จำเป็นได้ที่หน้าข้อมูลร่างกาย</p><button class="secondary-button" type="button" data-go="body">ไปหน้าข้อมูลร่างกาย</button>')+
      card('ประวัติการใช้งาน','<p class="muted small-text">รายการเข้าสู่ระบบและออกจากระบบล่าสุดของบัญชีนี้</p><div id="account-login-history" class="account-history">กำลังโหลดประวัติ…</div><button class="secondary-button" type="button" id="account-history-refresh">รีเฟรชประวัติ</button>')+
      card('ข้อมูลและความคืบหน้าของคุณ','<div class="account-summary-grid"><div><b>'+activities+'</b><small>กิจกรรมชีวิต</small></div><div><b>'+workouts+'</b><small>การฝึก</small></div><div><b>'+meals+'</b><small>รายการอาหาร</small></div><div><b>'+(data.timeLogs||[]).length+'</b><small>บันทึกเวลา</small></div></div><p class="muted small-text">ข้อมูลร่างกาย ตารางชีวิต โภชนาการ และประวัติการฝึกเก็บแยกตามบัญชีของคุณ</p><div class="button-row"><button type="button" class="secondary-button" data-go="exercise">ประวัติการฝึก</button><button type="button" class="secondary-button" data-go="nutrition">ข้อมูลโภชนาการ</button><button type="button" class="secondary-button" data-go="reports">รายงานความคืบหน้า</button></div>');
  }
  function renderSettings() {
    const oldKeys=['lhp_activities','lhp_logs','lhp_foods','lhp_body'];
    const p=data.preferences||{};
    const selected=(key,value)=>p[key]===value?'selected':'';
    const checked=key=>p[key]?'checked':'';
    const preferencesForm='<form id="site-preferences-form" class="form-grid">'+
      formField('ธีมเว็บไซต์','<select name="theme"><option value="system" '+selected('theme','system')+'>ตามการตั้งค่าอุปกรณ์</option><option value="light" '+selected('theme','light')+'>โหมดสว่าง</option><option value="dark" '+selected('theme','dark')+'>โหมดมืด</option></select>')+
      formField('ขนาดตัวอักษร','<select name="fontScale"><option value="small" '+selected('fontScale','small')+'>เล็ก</option><option value="normal" '+selected('fontScale','normal')+'>ปกติ</option><option value="large" '+selected('fontScale','large')+'>ใหญ่</option></select>')+
      formField('ความกว้างเนื้อหา','<select name="contentWidth"><option value="compact" '+selected('contentWidth','compact')+'>กะทัดรัด</option><option value="standard" '+selected('contentWidth','standard')+'>มาตรฐาน</option><option value="wide" '+selected('contentWidth','wide')+'>กว้าง</option></select>')+
      formField('ความหนาแน่นของหน้าจอ','<select name="density"><option value="comfortable" '+selected('density','comfortable')+'>โปร่ง อ่านง่าย</option><option value="compact" '+selected('density','compact')+'>แสดงข้อมูลได้มากขึ้น</option></select>')+
      '<label class="check-field"><input type="checkbox" name="reduceMotion" '+checked('reduceMotion')+'> ลดภาพเคลื่อนไหวและเอฟเฟกต์</label><div class="form-actions"><button class="primary-button">บันทึกการตั้งค่าเว็บไซต์</button><button class="secondary-button" type="button" id="reset-site-preferences">คืนค่าตั้งต้น</button></div></form>';

    return '<div class="page-title"><div><p class="eyebrow">PREFERENCES & DATA</p><h1>ตั้งค่าเว็บไซต์</h1><p class="muted">ปรับหน้าตาและวิธีแสดงผลให้เหมาะกับอุปกรณ์ของคุณ</p></div></div>'+
      card('การแสดงผลเว็บไซต์',preferencesForm)+
      card('เป้าหมายโภชนาการ (ตั้งค่าเอง)','<form id="targets-form" class="form-grid">'+formField('พลังงาน (kcal / วัน)','<input type="number" name="calories" min="0" value="'+data.targets.calories+'">')+formField('โปรตีน (g / วัน)','<input type="number" name="protein" min="0" value="'+data.targets.protein+'">')+formField('คาร์โบไฮเดรต (g / วัน)','<input type="number" name="carbs" min="0" value="'+data.targets.carbs+'">')+formField('ไขมัน (g / วัน)','<input type="number" name="fat" min="0" value="'+data.targets.fat+'">')+'<div class="form-actions"><button class="primary-button">บันทึกเป้าหมาย</button></div></form><p class="muted small-text">ค่าเริ่มต้นเว้นว่างไว้ เพราะเป้าหมายควรเหมาะกับแต่ละบุคคล</p>')+
      card('สำรองและย้ายข้อมูล','<p>ข้อมูลหลักของบัญชีจัดเก็บบน Supabase และแยกตามผู้ใช้ การส่งออกไฟล์ช่วยเก็บสำเนาสำรองส่วนตัว</p><div class="button-row"><button class="primary-button" id="export-data">ส่งออกข้อมูล JSON</button><label class="secondary-button file-button">นำเข้าไฟล์ JSON<input type="file" id="import-data" accept="application/json" hidden></label></div><p class="muted small-text">การนำเข้าจะรวมรายการจากไฟล์เข้ากับข้อมูลปัจจุบัน ไม่ลบข้อมูลเดิม</p>')+
      card('ข้อมูลจากต้นแบบเดิม',legacyCount?'<p>พบข้อมูลเดิม '+legacyCount+' รายการในคีย์จัดเก็บเก่า ข้อมูลเหล่านี้ยังคงอยู่ ไม่ได้ถูกลบหรือเขียนทับ</p><p class="muted small-text">ยังไม่นำเข้าข้อมูลอัตโนมัติ เพราะบันทึกเดิมบางรายการไม่มีวันที่จริง การกำหนดวันที่แทนอาจทำให้รายงานคลาดเคลื่อน</p>':'<p>ไม่พบข้อมูลจากต้นแบบเดิม')+
      card('ความเป็นส่วนตัว','<p>ข้อมูลส่วนตัวของบัญชีจัดเก็บในฐานข้อมูล Supabase และแยกตามบัญชีผู้ใช้ด้วย RLS เมื่อเปิดอนุญาตในโปรไฟล์การฝึก ฟีเจอร์โค้ชจะส่งเฉพาะโปรไฟล์ สถานที่/อุปกรณ์ ประวัติร่างกายและความพร้อม บันทึกอาหารและเป้าหมายโภชนาการล่าสุดเฉพาะเมื่อเปิดอนุญาตแยกต่างหาก ข้อความสนทนา และประวัติการฝึกที่เกี่ยวข้องไปยัง Google Gemini API เพื่อสร้างคำแนะนำ โดยไม่ส่งกิจกรรมชีวิตอื่น</p><p class="muted small-text">Gemini API Free Tier อาจนำเนื้อหาที่ส่งไปใช้ปรับปรุงผลิตภัณฑ์ของ Google โปรดหลีกเลี่ยงข้อมูลระบุตัวตนและข้อมูลสุขภาพที่ละเอียดอ่อน ข้อมูลร่างกายและโภชนาการจะไม่ถูกส่งโดยอัตโนมัติ</p><p class="muted small-text">API Key เก็บใน Environment Variable ฝั่งเซิร์ฟเวอร์ ไม่อยู่ในโค้ดหน้าเว็บ</p><button class="danger-button" id="clear-data">ลบข้อมูลในเว็บนี้ทั้งหมด</button>');
  }
  function render() {
    nav(); header();
    const pages={overview:renderOverview,health:renderHealth,schedule:renderSchedule,time:renderTime,exercise:renderExercise,nutrition:renderNutrition,body:renderBody,reports:renderReports,account:renderAccount,settings:renderSettings};
    $('#view').innerHTML=(pages[page]||renderOverview)();
    if(page==='exercise') loadExerciseMedia($('#view'));
    if (page==='health') bindHealth();
    if (page==='schedule') bindSchedule();
    if (page==='time') bindTime();
    if (page==='exercise') bindExercise();
    if (page==='nutrition') bindNutrition();
    if (page==='body') bindBody();
    if (page==='reports') bindReports();
    if (page==='settings') bindSettings();
    if (page==='account') { bindAccount(); loadAccountHistory(); }
    if (page==='overview') $('#overview-date')?.addEventListener('change',e=>{selectedDate=e.target.value;render()});
  }
  function bindSchedule() {
    $('#schedule-date').addEventListener('change',e=>{selectedDate=e.target.value;render()});
    $('#add-activity').addEventListener('click',()=>{editingActivity=null;$('#activity-editor').innerHTML=activityForm();bindActivityForm()});
    $$('[data-edit-activity]').forEach(b=>b.addEventListener('click',()=>{editingActivity=data.activities.find(x=>x.id===b.dataset.editActivity);$('#activity-editor').innerHTML=activityForm(editingActivity);bindActivityForm()}));
    $$('[data-delete-activity]').forEach(b=>b.addEventListener('click',()=>{if(confirm('ยืนยันลบกิจกรรมนี้หรือไม่?')){data.activities=data.activities.filter(x=>x.id!==b.dataset.deleteActivity);save()}}));
    $$('[data-status]').forEach(b=>b.addEventListener('click',()=>{const a=data.activities.find(x=>x.id===b.dataset.status);const options=['planned','completed','skipped','rescheduled'];a.status=options[(options.indexOf(a.status)+1)%options.length];save('เปลี่ยนสถานะแล้ว')}));
    $('#add-template')?.addEventListener('click',()=>{const template=[['06:30','07:00','ตื่นนอนและเตรียมตัว','ชีวิตประจำวัน'],['08:00','18:00','ทำงาน','งาน'],['18:00','18:40','ซื้ออาหารและกินข้าว','ชีวิตประจำวัน'],['18:40','19:20','อาบน้ำและพัก','ชีวิตประจำวัน'],['19:20','20:10','ออกกำลังกายหรือฟื้นตัว','ออกกำลังกาย'],['20:20','21:05','เรียน / ศึกษาด้วยตนเอง','เรียน'],['21:05','21:50','เล่นเกม / เวลาส่วนตัว','พักผ่อน'],['21:50','22:00','เตรียมตัวนอน','ชีวิตประจำวัน'],['22:00','06:30','นอนหลับ','พักผ่อน']];if(activityList(selectedDate).length&&!confirm('วันนี้มีกิจกรรมอยู่แล้ว ต้องการเพิ่มตารางตัวอย่างเข้าไปด้วยหรือไม่?'))return;data.activities.push(...template.map(([start,end,title,category])=>({id:uid(),date:selectedDate,start,end,title,category,status:'planned',notes:'ตารางเริ่มต้น ปรับเปลี่ยนได้ตามต้องการ'})));save('เพิ่มตารางตัวอย่างแล้ว คุณสามารถแก้ไขได้ตามต้องการ')});
  }
  function bindActivityForm() {
    $('#cancel-activity').addEventListener('click',()=>{$('#activity-editor').innerHTML='';editingActivity=null});
    $('#activity-form').addEventListener('submit',e=>{
      e.preventDefault();const f=new FormData(e.currentTarget), item={id:editingActivity?.id||uid(),title:f.get('title'),date:f.get('date'),start:f.get('start'),end:f.get('end'),category:f.get('category'),status:f.get('status'),notes:f.get('notes')};
      try { const valid=D.validateActivity(item);const overlaps=D.findOverlaps(valid,data.activities,editingActivity?.id);if(overlaps.length&&!confirm('เวลานี้ทับซ้อนกับ '+overlaps.map(x=>x.title).join(', ')+' ต้องการบันทึกต่อหรือไม่?'))return;
        if(editingActivity)data.activities=data.activities.map(x=>x.id===item.id?valid:x);else data.activities.push(valid);editingActivity=null;save('บันทึกกิจกรรมแล้ว');
      } catch(err){alert(err.message)}
    });
  }
  function bindTime() {
    $('#time-date').addEventListener('change',e=>{selectedDate=e.target.value;render()});
    $('#time-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget);const duration=Number(f.get('durationMinutes'));if(!Number.isInteger(duration)||duration<1||duration>1440)return alert('ระยะเวลาต้องเป็น 1–1440 นาที');const item={id:editingTimeLog?.id||uid(),date:f.get('date'),title:f.get('title'),category:f.get('category'),durationMinutes:duration,notes:f.get('notes'),createdAt:editingTimeLog?.createdAt||new Date().toISOString()};if(editingTimeLog)data.timeLogs=data.timeLogs.map(x=>x.id===item.id?item:x);else data.timeLogs.push(item);editingTimeLog=null;save('บันทึกเวลาแล้ว')});
    $$('[data-edit-log]').forEach(b=>b.addEventListener('click',()=>{editingTimeLog=data.timeLogs.find(x=>x.id===b.dataset.editLog);const form=$('#time-form');for(const [key,value] of Object.entries(editingTimeLog))if(form.elements[key])form.elements[key].value=value;form.querySelector('button[type="submit"],button:not([type])').textContent='บันทึกการแก้ไข';form.scrollIntoView({behavior:'smooth',block:'center'})}));
    $$('[data-delete-log]').forEach(b=>b.addEventListener('click',()=>{if(confirm('ลบบันทึกเวลานี้หรือไม่?')){data.timeLogs=data.timeLogs.filter(x=>x.id!==b.dataset.deleteLog);save()}}));
  }
  function bindExercise() {
    $('#exercise-date').addEventListener('change',e=>{selectedDate=e.target.value;render()});
    $('#coach-form').addEventListener('submit',e=>{e.preventDefault();const text=$('#coach-input').value.trim();if(!text)return alert('กรุณาพิมพ์ข้อความก่อนส่ง');$('#coach-input').value='';askWorkoutCoach(text)});
    $('#coach-history').addEventListener('click',()=>askWorkoutCoach(''));
    $('#coach-clear').addEventListener('click',clearCoachHistory);
    $$('[data-apply-plan]').forEach(b=>b.addEventListener('click',()=>applyWorkoutPlan(Number(b.dataset.applyPlan))));
    $$('[data-log-exercise]').forEach(b=>b.addEventListener('click',()=>{$('#exercise-editor').innerHTML=workoutForm(Number(b.dataset.logExercise));bindWorkoutForm(Number(b.dataset.logExercise))}));
    $$('[data-delete-workout]').forEach(b=>b.addEventListener('click',()=>{if(confirm('ลบบันทึกการฝึกนี้หรือไม่?')){data.workouts=data.workouts.filter(x=>x.id!==b.dataset.deleteWorkout);save()}}));
  }
  function bindWorkoutForm(index) {
    $('#cancel-exercise').addEventListener('click',()=>$('#exercise-editor').innerHTML='');
    $('#workout-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),ex=exerciseLibrary[index];data.workouts.push({id:uid(),date:f.get('date'),exercise:ex.name,sets:Number(f.get('sets')),reps:f.get('reps'),rest:Number(f.get('rest')),effort:f.get('effort'),notes:f.get('notes'),createdAt:new Date().toISOString()});save('บันทึกผลการฝึกแล้ว')});
  }
  function bindNutrition() {
    $('#nutrition-date').addEventListener('change',e=>{selectedDate=e.target.value;render()});
    $('#meal-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),entry={id:editingMeal?.id||uid(),date:f.get('date'),title:f.get('title'),meal:f.get('meal'),serving:f.get('serving'),calories:Number(f.get('calories')),protein:Number(f.get('protein')),carbs:Number(f.get('carbs')),fat:Number(f.get('fat')),source:f.get('source'),confidence:'estimated',createdAt:editingMeal?.createdAt||new Date().toISOString()};if(Object.values(entry).some(v=>typeof v==='number'&&(!Number.isFinite(v)||v<0)))return alert('กรุณาตรวจสอบตัวเลขโภชนาการ');if(editingMeal)data.meals=data.meals.map(x=>x.id===entry.id?entry:x);else data.meals.push(entry);editingMeal=null;save('บันทึกอาหารแล้ว')});
    $$('[data-edit-meal]').forEach(b=>b.addEventListener('click',()=>{editingMeal=data.meals.find(x=>x.id===b.dataset.editMeal);const form=$('#meal-form');for(const [key,value] of Object.entries(editingMeal))if(form.elements[key])form.elements[key].value=value;form.scrollIntoView({behavior:'smooth',block:'center'})}));
    $$('[data-delete-meal]').forEach(b=>b.addEventListener('click',()=>{if(confirm('ลบรายการอาหารนี้หรือไม่?')){data.meals=data.meals.filter(x=>x.id!==b.dataset.deleteMeal);save()}}));
  }
  function bindBody() {
    $('#training-profile-form').addEventListener('submit',async e=>{
      e.preventDefault();
      const form=e.currentTarget, f=new FormData(form);
      const equipmentStatus=String(f.get('equipmentStatus')||'unknown');
      const equipmentDetails=String(f.get('equipmentDetails')||'').trim();
      if(equipmentStatus==='known'&&!equipmentDetails){alert('กรุณาระบุชนิดอุปกรณ์ หรือเลือกว่ามีอุปกรณ์แต่ยังไม่ทราบชนิด');return;}
      const profile={
        age:f.get('age')===''?null:Number(f.get('age')),sex:String(f.get('sex')||''),goal:String(f.get('goal')||''),
        experience:String(f.get('experience')||''),equipment:equipmentStatus==='none'?'ไม่มีอุปกรณ์':equipmentStatus==='unknown'?'มีอุปกรณ์แต่ไม่ทราบชนิด':equipmentDetails,
        equipmentStatus,equipmentDetails,trainingLocation:String(f.get('trainingLocation')||'unknown'),
        trainingLocationDetails:String(f.get('trainingLocationDetails')||'').trim(),daysPerWeek:Number(f.get('daysPerWeek')),
        sessionMinutes:Number(f.get('sessionMinutes')),limitations:String(f.get('limitations')||'').trim(),
        preferences:String(f.get('preferences')||'').trim(),shareWithGemini:f.get('shareWithGemini')==='on',
        shareNutritionWithGemini:f.get('shareNutritionWithGemini')==='on',updatedAt:new Date().toISOString()
      };
      if(profile.age!==null&&(!Number.isFinite(profile.age)||profile.age<13||profile.age>100)){alert('กรุณาตรวจสอบอายุ');return;}
      if(!Number.isInteger(profile.daysPerWeek)||profile.daysPerWeek<1||profile.daysPerWeek>7){alert('จำนวนวันฝึกต้องอยู่ระหว่าง 1–7 วัน');return;}
      if(!Number.isInteger(profile.sessionMinutes)||profile.sessionMinutes<10||profile.sessionMinutes>180){alert('เวลาฝึกต้องอยู่ระหว่าง 10–180 นาที');return;}
      const button=form.querySelector('button[type="submit"],button:not([type])');
      if(button){button.disabled=true;button.textContent='กำลังบันทึก…';}
      data.trainingProfile=profile;
      await save('บันทึกโปรไฟล์การฝึกแล้ว');
    });
    $('#body-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),weight=Number(f.get('weight'));if(!(weight>0))return alert('กรุณากรอกน้ำหนักให้ถูกต้อง');const optional=k=>f.get(k)===''?null:Number(f.get(k));const entry={id:editingMeasurement?.id||uid(),date:f.get('date'),weight,height:optional('height'),waist:optional('waist'),sleep:optional('sleep'),restingHeartRate:optional('restingHeartRate'),energy:optional('energy'),soreness:optional('soreness'),pain:f.get('pain').trim(),water:optional('water'),notes:f.get('notes'),createdAt:editingMeasurement?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};if(editingMeasurement)data.measurements=data.measurements.map(x=>x.id===entry.id?entry:x);else data.measurements.push(entry);editingMeasurement=null;save('บันทึกประวัติร่างกายแล้ว')});
    $$('[data-edit-measurement]').forEach(b=>b.addEventListener('click',()=>{editingMeasurement=data.measurements.find(x=>x.id===b.dataset.editMeasurement);const form=$('#body-form');for(const [key,value] of Object.entries(editingMeasurement))if(form.elements[key]&&value!==null&&value!==undefined)form.elements[key].value=value;form.scrollIntoView({behavior:'smooth',block:'center'})}));
    $('[data-delete-measurement]').forEach(b=>b.addEventListener('click',()=>{if(confirm('ลบข้อมูลร่างกายรายการนี้หรือไม่?')){data.measurements=data.measurements.filter(x=>x.id!==b.dataset.deleteMeasurement);save()}}));
    $('#readiness-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),optional=k=>f.get(k)===''?null:Number(f.get(k));const entry={id:editingReadiness?.id||uid(),date:f.get('date'),sleep:optional('sleep'),daytimeRestMinutes:optional('daytimeRestMinutes'),trainingMinutes:optional('trainingMinutes'),energy:optional('energy'),soreness:optional('soreness'),stress:optional('stress'),pain:f.get('pain').trim(),notes:f.get('notes').trim(),createdAt:editingReadiness?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};if(Object.values(entry).some(v=>typeof v==='number'&&(!Number.isFinite(v)||v<0)))return alert('กรุณาตรวจสอบตัวเลข');if(editingReadiness)data.readinessLogs=data.readinessLogs.map(x=>x.id===entry.id?entry:x);else data.readinessLogs.push(entry);editingReadiness=null;save('บันทึกข้อมูลการฝึกและการพักแล้ว')});
    $('[data-edit-readiness]').forEach(b=>b.addEventListener('click',()=>{editingReadiness=data.readinessLogs.find(x=>x.id===b.dataset.editReadiness);const form=$('#readiness-form');for(const [key,value] of Object.entries(editingReadiness))if(form.elements[key]&&value!==null&&value!==undefined)form.elements[key].value=value;form.scrollIntoView({behavior:'smooth',block:'center'});form.querySelector('button[type="submit"],button:not([type])').textContent='บันทึกการแก้ไข'}));
    $('[data-delete-readiness]').forEach(b=>b.addEventListener('click',()=>{if(confirm('ลบประวัติการฝึกและการพักรายการนี้หรือไม่?')){data.readinessLogs=data.readinessLogs.filter(x=>x.id!==b.dataset.deleteReadiness);save()}}));
  }
  function bindReports() {
    $('#report-date').addEventListener('change',e=>{selectedDate=e.target.value;render()});
    $$('[data-period]').forEach(b=>b.addEventListener('click',()=>{reportPeriod=b.dataset.period;render()}));
  }
  function applySitePreferences() {
    const p=data.preferences||{};
    document.documentElement.dataset.theme=['light','dark','system'].includes(p.theme)?p.theme:'system';
    document.documentElement.dataset.fontScale=['small','normal','large'].includes(p.fontScale)?p.fontScale:'normal';
    const shell=$('.app-shell');
    if(shell){shell.dataset.width=['compact','standard','wide'].includes(p.contentWidth)?p.contentWidth:'standard';shell.dataset.density=p.density==='compact'?'compact':'comfortable';}
    document.body.classList.toggle('lhp-compact',p.density==='compact');
    document.body.classList.toggle('lhp-reduce-motion',!!p.reduceMotion);
  }
  function bindAccount() {
    $('#account-profile-form')?.addEventListener('submit',async e=>{e.preventDefault();const button=e.currentTarget.querySelector('button'),name=new FormData(e.currentTarget).get('display_name');button.disabled=true;try{await window.LHPAuth.updateDisplayName(name);notice='บันทึกชื่อโปรไฟล์แล้ว';render();}catch(error){alert('บันทึกโปรไฟล์ไม่สำเร็จ: '+error.message);button.disabled=false;}});
    $('#account-password-form')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget),current=String(f.get('current_password')||''),next=String(f.get('new_password')||''),confirmPassword=String(f.get('confirm_password')||'');if(next.length<8)return alert('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');if(next!==confirmPassword)return alert('รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน');if(next===current)return alert('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม');const button=e.currentTarget.querySelector('button');button.disabled=true;try{await window.LHPAuth.changePassword(current,next);alert('เปลี่ยนรหัสผ่านสำเร็จ');e.currentTarget.reset();}catch(error){alert('เปลี่ยนรหัสผ่านไม่สำเร็จ: '+error.message);}finally{button.disabled=false;}});
    $('#account-history-refresh')?.addEventListener('click',loadAccountHistory);
  }
  async function loadAccountHistory() {
    const target=$('#account-login-history');if(!target||page!=='account')return;
    target.textContent='กำลังโหลดประวัติ…';
    try{const rows=await window.LHPAuth.getLoginHistory(10);target.innerHTML=rows.length?rows.map(x=>'<div class="account-history-row"><b>'+(x.event_type==='sign_in'?'เข้าสู่ระบบ':'ออกจากระบบ')+'</b><span>'+new Date(x.created_at).toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short'})+'</span><small>'+esc(x.user_agent||'ไม่ทราบอุปกรณ์')+'</small></div>').join(''):'<p class="muted">ยังไม่มีประวัติการเข้าสู่ระบบ</p>';}catch(error){target.textContent='โหลดประวัติไม่สำเร็จ: '+error.message;}
  }
  function bindSettings() {
    $('#site-preferences-form')?.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget);data.preferences={...data.preferences,theme:f.get('theme'),fontScale:f.get('fontScale'),contentWidth:f.get('contentWidth'),density:f.get('density'),reduceMotion:f.get('reduceMotion')==='on'};applySitePreferences();save('บันทึกการตั้งค่าเว็บไซต์แล้ว')});
    $('#reset-site-preferences')?.addEventListener('click',()=>{if(!confirm('คืนค่าการแสดงผลเว็บไซต์เป็นค่าเริ่มต้นหรือไม่?'))return;const base=defaultData().preferences;data.preferences={...data.preferences,...base};applySitePreferences();render();save('คืนค่าการตั้งค่าเริ่มต้นแล้ว')});
    $('#targets-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget);data.targets={calories:Number(f.get('calories'))||0,protein:Number(f.get('protein'))||0,carbs:Number(f.get('carbs'))||0,fat:Number(f.get('fat'))||0};save('บันทึกเป้าหมายแล้ว')});
    $('#export-data').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='life-health-planner-'+today()+'.json';a.click();URL.revokeObjectURL(url)});
    $('#import-data').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const parsed=JSON.parse(await file.text());if(parsed.version!==2||!Array.isArray(parsed.activities)||!Array.isArray(parsed.timeLogs)||!Array.isArray(parsed.meals)||!Array.isArray(parsed.workouts)||!Array.isArray(parsed.measurements))throw new Error('รูปแบบไฟล์ไม่ตรงกับข้อมูลของ Life & Health Planner');for(const key of ['activities','timeLogs','meals','workouts','measurements','readinessLogs'])data[key].push(...(Array.isArray(parsed[key])?parsed[key]:[]).map(x=>({...x,id:uid()})));save('นำเข้าข้อมูลแล้ว');}catch(err){alert('นำเข้าข้อมูลไม่สำเร็จ: '+err.message)}e.target.value=''});
    $('#clear-data').addEventListener('click',()=>{if(confirm('ลบข้อมูลใหม่ทั้งหมดในเว็บนี้หรือไม่? การดำเนินการย้อนกลับไม่ได้ หากต้องการเก็บข้อมูลให้ส่งออกก่อน')){data=defaultData();save('ลบข้อมูลในเว็บนี้แล้ว')}});
  }
  $('#nav').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b){page=b.dataset.page;notice='';render()}});
  window.addEventListener('lhp:open-account',()=>{page='account';notice='';render();});
  $('#view').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b){page=b.dataset.go;render()}});
  $('#global-date').addEventListener('change',e=>{selectedDate=e.target.value;render()});
  $('#global-date').value=selectedDate;
  async function syncAccountData() {
    const button=$('#sync-account-button');
    if(!button||button.disabled)return;
    const originalLabel='ซิงค์ข้อมูลบัญชี';
    button.disabled=true;
    button.textContent='กำลังซิงค์…';
    $('#sync-account-button').textContent='กำลังซิงค์ข้อมูล…';
    try {
      const saved=await Promise.race([saveQueue,new Promise((_,reject)=>setTimeout(()=>reject(new Error('การรอบันทึกข้อมูลนานเกินกำหนด กรุณาลองใหม่อีกครั้ง')),18000))]);
      if(saved===false)throw new Error('มีรายการที่บันทึกไม่สำเร็จ กรุณาตรวจสอบข้อความแจ้งเตือนก่อนซิงค์ใหม่');
      const loaded=await Promise.race([window.LHPAuth.loadData(KEY),new Promise((_,reject)=>setTimeout(()=>reject(new Error('การซิงค์ข้อมูลใช้เวลานานเกินกำหนด กรุณาลองใหม่อีกครั้ง')),18000))]);
      data=normalizeData(loaded.data);
      lastSavedData=cloneData(data);
      applySitePreferences();
      notice=loaded.migrated?'นำเข้าข้อมูลเดิมเข้าบัญชีนี้แล้ว':'ซิงค์ข้อมูลล่าสุดจากบัญชีสำเร็จ';
      render();
      $('#sync-account-button').textContent='ซิงค์แล้ว';
    } catch(error) {
      notice='ซิงค์ข้อมูลไม่สำเร็จ: '+String(error?.message||'ไม่ทราบสาเหตุ');
      $('#notice').textContent=notice;
      $('#sync-account-button').textContent='ซิงค์ไม่สำเร็จ';
      console.error('ซิงค์ข้อมูลบัญชีไม่สำเร็จ',error);
      alert(notice);
    } finally {
      button.disabled=false;
      button.textContent=originalLabel;
    }
  }
  $('#sync-account-button')?.addEventListener('click',syncAccountData);
  async function initializeStorage() {
    const retryButton=$('#retry-cloud-load');
    if(retryButton){retryButton.disabled=true;retryButton.textContent='กำลังลองโหลด…';}
    try {
      const authState=await Promise.race([window.LHPAuth.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('ระบบสมาชิกยังเริ่มไม่เสร็จ กรุณาลองใหม่')),18000))]);
      if(authState?.error)throw authState.error;
      const user=window.LHPAuth.getUser();
      if(!user?.id) {
        $('#sync-account-button').textContent='กรุณาเข้าสู่ระบบ';
        return;
      }
      const loaded=await Promise.race([window.LHPAuth.loadData(KEY),new Promise((_,reject)=>setTimeout(()=>reject(new Error('โหลดข้อมูลบัญชีเกินเวลาที่กำหนด กรุณากดลองโหลดอีกครั้ง')),35000))]);
      data=normalizeData(loaded.data);
      lastSavedData=cloneData(data);
      applySitePreferences();
      notice=loaded.migrated?'กู้คืนข้อมูลสำรองของบัญชีนี้แล้ว':loaded.empty?'บัญชีนี้ยังไม่มีข้อมูลบนคลาวด์ หากเคยบันทึกข้อมูลไว้ในบัญชีอื่น กรุณาออกจากระบบแล้วเข้าสู่บัญชีเดิม ข้อมูลของบัญชีเดิมยังไม่ถูกลบ':'';
      render();
      $('#sync-account-button').textContent='โหลดข้อมูลแล้ว';
    } catch(error) {
      console.error('เปิดระบบจัดเก็บข้อมูลบนคลาวด์ไม่สำเร็จ',error);
      notice='โหลดข้อมูลบัญชีไม่สำเร็จ: '+String(error?.message||'ไม่ทราบสาเหตุ');
      $('#nav').innerHTML='';
      $('#sync-account-button').textContent='โหลดข้อมูลไม่สำเร็จ';
      $('#notice').textContent=notice;
      $('#view').innerHTML='<section class="panel"><h2>ยังโหลดข้อมูลบัญชีไม่ได้</h2><p class="muted">'+esc(notice)+'</p><p class="muted">ข้อมูลเดิมยังไม่ถูกลบ และระบบจะไม่บันทึกข้อมูลว่างทับฐานข้อมูล</p><button type="button" class="primary-button" id="retry-cloud-load">ลองโหลดอีกครั้ง</button></section>';
      $('#retry-cloud-load')?.addEventListener('click',initializeStorage);
    } finally {
      const retry=$('#retry-cloud-load');
      if(retry){retry.disabled=false;retry.textContent='ลองโหลดอีกครั้ง';}
    }
  }
  initializeStorage();
})();
