export const methods = Object.freeze({source:'По источнику',link:'По конкретной ссылке',mutual:'По понятиям'});
export const sources = ['Reuters','BBC News','РБК','FIFA','УЕФА','ЦБ РФ','Росстат','Мосбиржа'];
export function safeLink(raw){
  if(typeof raw!=='string'||raw.length>1000||/[\s<>]/u.test(raw)||!/^https?:\/\//i.test(raw))return null;
  try{
    const url=new URL(raw);
    if(!['http:','https:'].includes(url.protocol)||!url.hostname||url.username||url.password)return null;
    return url.href;
  }catch{return null}
}
export function normalizeCriterion(values){
  const victory_criterion=String(values.criterion??'').trim();
  if(victory_criterion.length<10||victory_criterion.length>800)throw Error('Опишите, при каком результате ответ считается «Да» или «Нет» (10–800 символов).');
  const resolution_method=values.method;
  if(!Object.hasOwn(methods,resolution_method))throw Error('Выберите способ определения победителя.');
  let resolution_source=null,resolution_url=null;
  if(resolution_method==='source'){
    resolution_source=String(values.source??'').trim();
    if(resolution_source.length<2||resolution_source.length>120)throw Error('Укажите конкретный источник (2–120 символов).');
  }else if(resolution_method==='link'){
    resolution_url=safeLink(String(values.link??'').trim());
    if(!resolution_url||resolution_url.length>1000)throw Error('Укажите действительную ссылку HTTP или HTTPS без логина и пароля.');
  }
  return {victory_criterion,resolution_method,resolution_source,resolution_url};
}
