(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  if(root) root.LHPHealth=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const DAY=86400000;
  const finite=value=>Number.isFinite(Number(value))&&value!==null&&value!==''?Number(value):null;
  function shiftDate(value,days){
    const d=new Date(value+'T12:00:00');
    d.setDate(d.getDate()+days);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  function latestByDate(records){
    const chosen=new Map();
    for(const item of records){
      const date=String(item.date||'');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
      const previous=chosen.get(date);
      const time=Date.parse(item.updatedAt||item.createdAt||0)||0;
      const oldTime=previous?(Date.parse(previous.updatedAt||previous.createdAt||0)||0):-1;
      if(!previous||time>=oldTime)chosen.set(date,item);
    }
    return [...chosen.values()].sort((a,b)=>a.date.localeCompare(b.date));
  }
  function collectSleep(data){
    const readiness=(Array.isArray(data.readinessLogs)?data.readinessLogs:[]).filter(x=>finite(x.sleep)>0);
    const readinessDates=new Set(readiness.map(x=>x.date));
    const measurements=(Array.isArray(data.measurements)?data.measurements:[]).filter(x=>finite(x.sleep)>0&&!readinessDates.has(x.date));
    return latestByDate([...measurements,...readiness]);
  }
  function sumMeals(meals,start,end){
    return (Array.isArray(meals)?meals:[]).filter(x=>x.date>=start&&x.date<=end).reduce((sum,item)=>{
      for(const key of ['calories','protein','carbs','fat'])sum[key]+=Math.max(0,finite(item[key])||0);
      sum.entries++;
      return sum;
    },{calories:0,protein:0,carbs:0,fat:0,entries:0});
  }
  function analyze(data,date){
    const start=shiftDate(date,-6), sleepRecords=collectSleep(data);
    const weekSleep=sleepRecords.filter(x=>x.date>=start&&x.date<=date);
    const todaySleep=weekSleep.find(x=>x.date===date)||null;
    const sleepAverage=weekSleep.length?weekSleep.reduce((s,x)=>s+(finite(x.sleep)||0),0)/weekSleep.length:null;
    const todayNutrition=sumMeals(data.meals,date,date);
    const weekNutrition=sumMeals(data.meals,start,date);
    const workouts=(Array.isArray(data.workouts)?data.workouts:[]).filter(x=>x.date>=start&&x.date<=date);
    const workoutDays=new Set(workouts.map(x=>x.date)).size;
    const movementMinutes=(Array.isArray(data.timeLogs)?data.timeLogs:[]).filter(x=>x.date>=start&&x.date<=date&&/ออกกำลังกาย/.test(String(x.category||''))).reduce((s,x)=>s+Math.max(0,finite(x.durationMinutes)||0),0);
    const measurements=(Array.isArray(data.measurements)?data.measurements:[]).slice().filter(x=>x.date<=date).sort((a,b)=>a.date.localeCompare(b.date));
    const latestMeasurement=measurements[measurements.length-1]||null;
    const latestHeight=[...measurements].reverse().find(x=>finite(x.height)>0);
    const bmi=latestMeasurement&&latestHeight&&finite(latestMeasurement.weight)>0?finite(latestMeasurement.weight)/Math.pow(finite(latestHeight.height)/100,2):null;
    const priorWeight=[...measurements].reverse().find(x=>x!==latestMeasurement&&finite(x.weight)>0);
    const weightChange=latestMeasurement&&priorWeight?finite(latestMeasurement.weight)-finite(priorWeight.weight):null;
    const readiness=latestByDate(data.readinessLogs||[]).find(x=>x.date===date)||null;
    const targets=data.targets||{};
    const targetStatus={};
    for(const key of ['calories','protein','carbs','fat']){
      const target=finite(targets[key]);
      targetStatus[key]=target>0?{target,actual:todayNutrition[key],ratio:todayNutrition[key]/target}:null;
    }
    return {
      date,start,end:date,sleep:{today:todaySleep?finite(todaySleep.sleep):null,average7:sleepAverage,days7:weekSleep.length,quality:todaySleep?finite(todaySleep.sleepQuality):null},
      nutrition:{today:todayNutrition,week:weekNutrition,targets:targetStatus},
      activity:{workoutSessions7:workouts.length,strengthDays7:workoutDays,movementMinutes7:movementMinutes},
      body:{latest:latestMeasurement,bmi,weightChange,measurementCount:measurements.length},
      readiness,
      completeness:{sleep:weekSleep.length>0,nutrition:todayNutrition.entries>0,activity:workouts.length>0||movementMinutes>0,body:measurements.length>0}
    };
  }
  function sleepDuration(start,end){
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(start))||!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(end)))return null;
    const [sh,sm]=start.split(':').map(Number),[eh,em]=end.split(':').map(Number);
    let minutes=eh*60+em-(sh*60+sm);
    if(minutes===0)return null;
    if(minutes<0)minutes+=1440;
    return minutes/60;
  }
  return {analyze,collectSleep,sleepDuration,shiftDate};
});
