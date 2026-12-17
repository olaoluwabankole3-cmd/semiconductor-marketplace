const {field,uuid}=require('./intake-server.cjs');
const currencies=['USD','NGN','EUR','GBP','INR'];
const areas=['Digital design','Verification','Analog & mixed signal','Physical design','FPGA','RF & microwave','Device engineering','Process & fabrication','Packaging & chiplets','Test & reliability','Embedded systems','Architecture','EDA & software','Photonics','Other'];
function validate(ok){if(!ok)throw Error('Invalid field: marketplace');}
function terms(b){
 if(!['Request','Service','IP'].includes(b.kind))return {};
 const area=b.market_area||'';
 validate(!area||areas.includes(area));
 const hasPrice=b.guide_price!=null&&b.guide_price!=='';
 const hasDays=b.lead_days!=null&&b.lead_days!=='';
 if(hasPrice)validate(/^\d{1,9}(\.\d{1,2})?$/.test(String(b.guide_price))&&Number(b.guide_price)>0&&currencies.includes(b.price_unit));
 if(hasDays)validate(/^\d{1,4}$/.test(String(b.lead_days))&&+b.lead_days>=1&&+b.lead_days<=1095);
 return {market_area:area,deliverables:field(b.deliverables??'',600),license_terms:b.kind==='IP'?field(b.license_terms??'',240):'',
 guide_price:hasPrice?Number(b.guide_price):null,price_unit:hasPrice?b.price_unit:null,lead_days:hasDays?Number(b.lead_days):null};
}
function filter(params,b){
 if(b.category){
   validate(['Request','Service','IP','Suppliers'].includes(b.category));
   params.set('kind',b.category==='Suppliers'?'in.(Service,IP)':'eq.'+b.category);
 }
 if(b.market_area){validate(areas.includes(b.market_area));params.set('market_area','eq.'+b.market_area);}
 if(b.firms===true)params.set('company','not.is.null');
 if(b.unit){validate(currencies.includes(b.unit));params.set('price_unit','eq.'+b.unit);}
 if(b.sort==='price')params.set('order','price_unit.asc.nullslast,guide_price.asc.nullslast,id.desc');
 else if(b.sort==='days')params.set('order','lead_days.asc.nullslast,id.desc');
}
async function compare(db,b,uid,offset){
 validate(uuid.test(b.entryId));
 const [brief]=await db('entries?select=id,title,owner,assigned,closed,price_unit,guide_price,lead_days,deliverables,market_area&id=eq.'+b.entryId+'&kind=eq.Request&owner=eq.'+uid);
 if(!brief||brief.owner!==uid)throw Object.assign(Error('Private listing'),{status:403});
 const params=new URLSearchParams({select:'id,sender,message,amount,currency,days,plan,stage,chosen,checkpoint,pending_review,selected_at,profiles!proposals_sender_fkey(name,headline)',entry:'eq.'+b.entryId,limit:'13',offset});
 if(b.shortlist===true)params.set('stage','eq.Shortlisted');
 params.set('order',b.sort==='price'?'currency.asc,amount.asc,id.asc':b.sort==='days'?'days.asc,id.asc':'created_at.desc,id.desc');
 const rows=await db('proposals?'+params);
 return {brief,rows:rows.slice(0,12),more:rows.length>12};
}
module.exports={terms,filter,compare};
