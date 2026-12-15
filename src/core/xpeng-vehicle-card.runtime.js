/**
 * XPENG Dashboard v1.0.2 — two-screen vehicle status and charging dashboard (read-only).
 * Independent implementation. Uses no external vehicle-control APIs.
 * Reads only Home Assistant state. Does not send vehicle commands.
 */
const XP_INVALID = new Set(['unknown','unavailable','none','null','']);
const XP_KEYS = Object.freeze({
 model:['sensor','vehicle_model'],name:['sensor','vehicle_name'],powertrain:['sensor','vehicle_powertrain'],
 connection:['sensor','api_connection_status'],soc:['sensor','soc','battery'],range:['sensor','range_km','estimated_range'],
 charging:['binary_sensor','is_charging','charging'],plugged:['binary_sensor','is_plugged_in','plugged_in'],target:['sensor','charge_target','charging_target'],
 power:['sensor','charge_power_kw','charging_power'],energy:['sensor','charge_session_energy_kwh','charge_session_energy'],remaining:['sensor','charge_remaining_min','charge_remaining'],
 current:['sensor','charge_current_a','charge_current'],current_limit:['sensor','charge_current_limit_a','charge_current_limit'],voltage:['sensor','charge_voltage_v','charge_voltage'],odometer:['sensor','odometer_km','odometer'],
 locked:['binary_sensor','is_locked','locked'],door_fl:['binary_sensor','door_front_left_open'],
 door_fr:['binary_sensor','door_front_right_open'],door_rl:['binary_sensor','door_rear_left_open'],
 door_rr:['binary_sensor','door_rear_right_open'],trunk:['binary_sensor','trunk_open'],hood:['binary_sensor','hood_open'],
 climate:['binary_sensor','climate_active'],cabin:['sensor','cabin_temperature_c','cabin_temperature'],outside:['sensor','outside_temperature_c','outside_temperature'],
 fan_speed:['sensor','hvac_fan_speed','fan_speed'],
 health:['sensor','battery_soh','battery_health'],battery_voltage:['sensor','battery_voltage'],
 battery_current:['sensor','battery_current'],battery_12v:['sensor','battery_12v_voltage_v','12v_supply_voltage'],
 tire_fl:['sensor','tire_pressure_front_left_kpa','front_left_tire_pressure'],tire_fr:['sensor','tire_pressure_front_right_kpa','front_right_tire_pressure'],
 tire_rl:['sensor','tire_pressure_rear_left_kpa','rear_left_tire_pressure'],tire_rr:['sensor','tire_pressure_rear_right_kpa','rear_right_tire_pressure'],
 fuel:['sensor','fuel_level_pct','fuel_level'],fuel_range:['sensor','fuel_range_km','fuel_powered_range'],combined:['sensor','total_range_km','combined_range'],
 last_update:['sensor','last_update','last_vehicle_update'],location:['device_tracker','location'],
 speed:['sensor','vehicle_speed_kmh','vehicle_speed']
});
/* Xpengtk (xpengtoolkit/xpengtoolkit) aliases.
 * Home Assistant creates entity IDs from translated names, not unique_id keys.
 * These aliases are additional automatic read-only sources. Never infer commands
 * from a matching name, and keep manual mappings authoritative.
 */
const XP_XPENGTK_KEYS = Object.freeze({
 connection:[['binary_sensor','mqtt_connected']],
 soc:[['sensor','battery_soc'],['sensor','battery']],
 range:[['sensor','range']],
 charging:[['binary_sensor','charging'],['sensor','charging_state']],
 plugged:[['binary_sensor','plugged_in']],
 target:[['number','charge_limit_control'],['number','charge_limit'],['sensor','max_charge']],
 power:[['sensor','charge_power']],
 remaining:[['sensor','charge_time_remaining']],
 current:[['sensor','charge_current']],
 current_limit:[['sensor','charge_limit'],['number','charge_current_limit_control']],
 voltage:[['sensor','charge_voltage']],
 odometer:[['sensor','odometer']],
 tire_fl:[['sensor','tyre_pressure_fl'],['sensor','tyre_pressure_front_left']],
 tire_fr:[['sensor','tyre_pressure_fr'],['sensor','tyre_pressure_front_right']],
 tire_rl:[['sensor','tyre_pressure_rl'],['sensor','tyre_pressure_rear_left']],
 tire_rr:[['sensor','tyre_pressure_rr'],['sensor','tyre_pressure_rear_right']],
 last_update:[['sensor','last_data_update'],['sensor','last_update']],
 cabin:[['sensor','cabin_temperature']],
 speed:[['sensor','speed']],
 location:[['device_tracker','location']],
 locked:[['binary_sensor','locked'],['lock','door_lock']],
 climate:[['binary_sensor','hvac_on'],['binary_sensor','climate']],
 fan_speed:[['sensor','hvac_fan_speed'],['sensor','fan_speed']],
 door_fl:[['binary_sensor','driver_door']],
 door_fr:[['binary_sensor','passenger_door']],
 door_rl:[['binary_sensor','rear_left_door']],
 door_rr:[['binary_sensor','rear_right_door']],
 trunk:[['binary_sensor','trunk'],['cover','trunk'],['cover','trunk_cover']],
 hood:[['binary_sensor','bonnet']]
});


function xpNextSeatOption(current,choices,suffix){
 if(!Array.isArray(choices)||!choices.includes('Off'))return null;
 const levels=suffix==='steering_wheel_heat_select'?['Low','Medium','High']
   :suffix.includes('ventilation')?['Ventilation 1','Ventilation 2','Ventilation 3']
   :['Heat 1','Heat 2','Heat 3'];
 const valid=levels.filter(o=>choices.includes(o));
 if(!valid.length)return null;
 if(current==='Off')return valid[0];
 const i=valid.indexOf(current);
 if(i<0)return null;
 return i===valid.length-1?'Off':valid[i+1];
}
function xpSeatLevel(option){
 if(option==='Off')return '0';
 return ({Low:'1',Medium:'2',High:'3'})[option]||/ [123]$/.exec(option||'')?.[0]?.trim()||'—';
}

const XP_UNIQUE_KEYS=Object.freeze({
 soc:[['sensor','battery_soc']],range:[['sensor','range']],odometer:[['sensor','odometer']],
 connection:[['binary_sensor','mqtt_connected']],charging:[['binary_sensor','charging']],
 plugged:[['binary_sensor','plugged_in']],target:[['number','charge_limit_control'],['number','charge_limit'],['sensor','max_charge']],
 power:[['sensor','charge_power']],remaining:[['sensor','charge_time_remaining']],
 current:[['sensor','charge_current']],current_limit:[['sensor','charge_limit'],['number','charge_current_limit_control']],voltage:[['sensor','charge_voltage']],
 tire_fl:[['sensor','tyre_pressure_fl']],tire_fr:[['sensor','tyre_pressure_fr']],
 tire_rl:[['sensor','tyre_pressure_rl']],tire_rr:[['sensor','tyre_pressure_rr']],
 last_update:[['sensor','last_data_update'],['sensor','last_update']],
 cabin:[['sensor','cabin_temperature']],speed:[['sensor','speed']],
 location:[['device_tracker','location']],locked:[['binary_sensor','locked'],['lock','door_lock']],
 climate:[['binary_sensor','hvac_on'],['binary_sensor','climate']],fan_speed:[['sensor','hvac_fan_speed'],['sensor','fan_speed']],door_fl:[['binary_sensor','driver_door']],
 door_fr:[['binary_sensor','passenger_door']],door_rl:[['binary_sensor','rear_left_door']],
 door_rr:[['binary_sensor','rear_right_door']],trunk:[['binary_sensor','trunk'],['cover','trunk'],['cover','trunk_cover']],
 hood:[['binary_sensor','bonnet']]
});
/* Resolves Xpengtk stable unique IDs from HA Entity Registry so user-renamed
 * entity IDs work automatically. Never mingle different XPENG devices.
 */
function xpVehicleRegistryRows(rows,prefix,deviceSelector){
 const own=Array.isArray(rows)?rows.filter(e=>e?.platform==='xpeng'
   && typeof e.unique_id==='string'&&e.unique_id.startsWith('xpeng_')
   && typeof e.entity_id==='string'&&/^[a-z_]+\.[a-z0-9_]+$/.test(e.entity_id)):[];
 const gps=own.filter(e=>e.unique_id.endsWith('_location')&&e.entity_id.startsWith('device_tracker.'));
 const prefixMatches=e=>e.entity_id.startsWith(e.entity_id.split('.')[0]+'.'+prefix+'_')
   ||e.unique_id.startsWith(prefix+'_');
 const groups=new Map();
 const groupKey=e=>{
   const marker=/^(xpeng_[^_]+)_/.exec(e?.unique_id||'')?.[1];
   return e?.device_id?'device:'+e.device_id:marker?'vehicle:'+marker:null;
 };
 for(const e of own){
   const group=groupKey(e);
   if(!group)continue;
   if(!groups.has(group))groups.set(group,[]);
   groups.get(group).push(e);
 }
 const selectedEntry=own.find(e=>deviceSelector&&(e.device_id===deviceSelector||e.entity_id===deviceSelector));
 const matchingGroups=new Set(own.filter(prefixMatches).map(groupKey).filter(Boolean));
 let selectedGroup=deviceSelector
   ?(selectedEntry?groupKey(selectedEntry):null)
   :matchingGroups.size===1?[...matchingGroups][0]
   :matchingGroups.size>1?null
   :groups.size===1?[...groups.keys()][0]:null;
 let sameVehicle=selectedGroup?groups.get(selectedGroup):null;
 if(deviceSelector&&!selectedEntry)return {byKey:Object.create(null),entries:[],message:'vehicle_not_found'};
 if(!sameVehicle)return {byKey:Object.create(null),entries:[],message:groups.size>1?'multiple_vehicles':groups.size===0?'no_vehicle':'vehicle_not_selected'};
 // Resolve every entity attached to the selected Xpengtk device, even when
 // Location is disabled/deleted. Entity IDs may be user-renamed; unique IDs
 // and the HA device registry keep the association intact.
 const marker=/^(xpeng_[^_]+)_/.exec(sameVehicle[0]?.unique_id)?.[1]+'_';
 const byKey=Object.create(null);
 for(const e of sameVehicle){
   const prefixMatch=/^(xpeng_[^_]+)_/.exec(e.unique_id)?.[1]+'_';
   const suffix=prefixMatch&&prefixMatch===marker?e.unique_id.slice(marker.length):null;
   if(suffix)byKey[e.entity_id.split('.')[0]+'.'+suffix]=e.entity_id;
 }
 return {byKey,entries:sameVehicle,message:gps.length===0?'location_not_registered':null};
}

/* Local ID aliases only when HA Entity Registry is not readable. */
const XP_CONTROL_FALLBACKS=Object.freeze({
 'climate.cabin_climate':'climate',
 'number.charge_limit_control':'charge_limit','number.fan_speed_control':'fan_speed',
 'button.start_charge':'start_charging','button.stop_charge':'stop_charging',
 'select.driver_seat_heat_select':'driver_seat_heating',
 'select.passenger_seat_heat_select':'passenger_seat_heating',
 'select.driver_seat_ventilation_select':'driver_seat_ventilation',
 'select.passenger_seat_ventilation_select':'passenger_seat_ventilation',
 'select.left_rear_seat_heat_select':'left_rear_seat_heating',
 'select.right_rear_seat_heat_select':'right_rear_seat_heating',
 'select.left_rear_seat_ventilation_select':'left_rear_seat_ventilation',
 'select.right_rear_seat_ventilation_select':'right_rear_seat_ventilation',
 'select.steering_wheel_heat_select':'steering_wheel_heating',
 'sensor.slow_charge_port':'slow_charge_port',
 'binary_sensor.windows':'windows',
 'cover.trunk':['trunk_cover'],'cover.windows':['windows_cover'],'cover.charge_port':['charge_port_cover'],
 'switch.defrost_switch':'front_defrost',
 // Official Xpengtk >=0.6.28 uses climate_* unique IDs, but its English
 // entity names omit that prefix. Resolve registry first, then these names.
 'switch.climate_max_cooling':'maximum_cooling',
 'switch.climate_max_heating':'maximum_heating',
 'switch.climate_rear_defrost':'rear_window_defroster',
 'switch.climate_refresh':'refresh',
 'switch.climate_sterilisation':'sterilisation',
 'switch.climate_ac_cleaning':'a_c_cleaning',
 'switch.climate_pet_mode':'pet_mode',
 'switch.maximum_cooling':'maximum_cooling',
 'switch.maximum_heating':'maximum_heating',
 'switch.rear_window_defroster':'rear_window_defroster',
 'switch.refresh':'refresh',
 'switch.sterilisation':'sterilisation',
 'switch.a_c_cleaning':'a_c_cleaning',
 'switch.pet_mode':'pet_mode',

 'switch.sentinel_switch':'x_guard',
 'number.sentinel_sensitivity_control':'sentinel_sensitivity',
 'switch.trunk_power_switch':'trunk_power',
 'number.trunk_power_timer_control':'trunk_power_timer',
 'switch.auto_upgrade_switch':'ota_auto_upgrade',
 'sensor.maintenance':'next_maintenance',
 'sensor.vehicle_identity':'vehicle_identity',
 'sensor.charge_schedule_start':'charge_schedule_start',
 'sensor.charge_schedule_end':'charge_schedule_end',
 'sensor.ota_upgrade':'ota_update',
 'calendar.hvac_schedule_calendar':'hvac_schedule'
});

/* Official Home Assistant Material Design Icons only.
 * Outlined UI icons for a contemporary, consistent glass interface.
 * Seat/tire/HVAC pictograms retain the exact official specialised MDI glyphs.
 * For Hebrew (RTL), the contextual Back arrow points right.
 */
const XP_ICONS = Object.freeze({
 home:'mdi:home-outline',
 // Genuine vehicle-door security symbols distinguish the next action.
 lock:'mdi:car-door-lock',
 unlock:'mdi:car-door-lock-open',
 car:'mdi:car-outline',
 // Official automotive MDI pictograms, no house-window glyphs.
 // MDI has no dedicated power-side-window-open glyph; the dynamic
 // Hebrew action labels still distinguish opening from closing.
 windows:'mdi:car-door',
 windows_open:'mdi:car-door',
 // Side-profile SUV with official MDI lift/lower action badge: no front view.
 trunk:'mdi:car-back',
 trunk_open:'mdi:car-back',
 trunk_close:'mdi:car-back',
 trunk_lift:'mdi:arrow-up-bold',
 trunk_lower:'mdi:arrow-down-bold',
 horn:'mdi:bullhorn-outline',
 flash:'mdi:car-light-high',
 auto:'mdi:autorenew',
 windscreen:'mdi:car-defrost-front',
 snowflake:'mdi:snowflake',
 port_open:'mdi:power-plug-outline',
 fan:'mdi:fan',
 bolt:'mdi:lightning-bolt',
 pin:'mdi:map-marker-outline',
 arrow:'mdi:chevron-right',
 back:'mdi:arrow-right',
 refresh:'mdi:refresh',
 settings:'mdi:cog-outline',
 maintenance:'mdi:wrench-outline',
 thermometer:'mdi:thermometer',
 tire:'mdi:tire',
 seat_heat:'mdi:car-seat-heater',
 seat_vent:'mdi:car-seat-cooler',
 wheel_heat:'mdi:steering',
 info:'mdi:information-outline',
 clock:'mdi:clock-outline',
 battery:'mdi:battery-outline',
 power:'mdi:power',
 plug:'mdi:power-plug-outline',
 check:'mdi:check-circle-outline',
 carfront:'mdi:car-outline',
 shield:'mdi:shield-check-outline',
 sun:'mdi:white-balance-sunny',
 ampere:'mdi:alpha-a-circle-outline',
 voltage:'mdi:alpha-v-circle-outline',
 gauge:'mdi:speedometer',
 station:'mdi:ev-station',
 wifi:'mdi:wifi'
});
/** Render native Home Assistant MDI glyphs, never home-made SVG icons. */
function xpIcon(name,size=22){
 const mdi=XP_ICONS[name]||XP_ICONS.info;
 const px=Math.max(12,Math.min(80,Number(size)||22));
 const glyph='<ha-icon class="xp-mdi-icon" icon="'+mdi+'" style="--xp-icon-size:'+px+'px" aria-hidden="true"></ha-icon>';
 // Purpose-built accessible side-profile icon for the owner's open-tailgate
 // reference. A vector in the distributed bundle, no third-party image fetch.
 // Real action labels still come from the live vehicle state.
 if(['trunk','trunk_open','trunk_close'].includes(name)){
   return '<svg class="xp-mdi-icon xp-tailgate-icon" viewBox="0 0 64 36" role="img"'+
     ' aria-label="Open trunk" style="--xp-icon-size:'+px+'px" xmlns="http://www.w3.org/2000/svg">'+
     '<g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">'+
       '<path d="M5 26v-6c0-2.4 1.8-4 4.3-4H20l6.9-8.1h12.2c2.4 0 3.9 1.1 5.3 3.3l4.6 6.8h4.2v-4"/>'+
       '<path d="M53.2 14 59.8 5.5h3.1M53.2 14.5c3.5.6 5.6 3 5.6 6v5.5h-5.7M14.5 26H5M43.6 26H28.2"/>'+
       '<circle cx="21.4" cy="26" r="4.2"/><circle cx="49.1" cy="26" r="4.2"/>'+
       '<path d="M26.6 8.7v7.3h19.2M37 8.7v7.3M9.3 16h11.2"/>'+
     '</g></svg>';
 }
 return glyph;
}
function xpEsc(v){return String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}

/* English-only interface, regardless of Home Assistant's selected language. */
function xpIsEnglish(){return true;}
function xpLocalizeMarkup(value){return String(value).replaceAll('dir="rtl"','dir="ltr"').replaceAll('icon="mdi:arrow-right"','icon="mdi:arrow-left"');}
let XP_MAP_HELPERS_PROMISE=null;
function xpNum(v,dec=0){if(v===null||v===undefined||v===''||!Number.isFinite(Number(v)))return '—';return Number(v).toLocaleString('en-US',{maximumFractionDigits:dec});}
function xpConnText(v){
  const raw=String(v??'').trim().toLowerCase();
  if(!raw || ['not_configured','not_connected','unavailable','unknown','none','null','offline'].includes(raw))return 'Not connected';
  if(['connected','online','on','true','1'].includes(raw))return 'Connected';
  if(['off','false','0'].includes(raw))return 'Not connected';
  if(['error','connection_error','auth_error'].includes(raw))return 'Connection error';
  return String(v).replace(/_/g,' ');
}
// Connection status and vehicle telemetry freshness are independent. A live MQTT
// transport does not prove the car has sent a recent update. Do not use HA's
// entity.last_updated: it can advance on integration-side state refreshes.
function xpVehicleDataStatus(raw,now=Date.now()){
  if(raw===null||raw===undefined||String(raw).trim()==='')return {state:'unknown',age:'Unavailable',timestamp:null};
  const value=String(raw).trim();
  if(XP_INVALID.has(value.toLowerCase()))return {state:'unknown',age:'Unavailable',timestamp:null};
  let timestamp;
  if(/^\d{10}(?:\.\d+)?$/.test(value))timestamp=Number(value)*1000;
  else if(/^\d{13}$/.test(value))timestamp=Number(value);
  else timestamp=Date.parse(value);
  if(!Number.isFinite(timestamp)||timestamp<=0||timestamp>now+5*60*1000)
    return {state:'unknown',age:'Unavailable',timestamp:null};
  const elapsed=Math.max(0,now-timestamp);
  const minutes=Math.floor(elapsed/60000);
  const age=minutes<1?'Just now':minutes<60?minutes+'m ago':minutes<1440?
    Math.floor(minutes/60)+'h '+(minutes%60)+'m ago':Math.floor(minutes/1440)+'d '+Math.floor((minutes%1440)/60)+'h ago';
  // A parked G6 can sleep. "Old" is a timestamp observation, not an API fault.
  return {state:elapsed>2*60*60*1000?'old':'recent',age,timestamp};
}
function xpBool(v){
  const state=String(v??'').trim().toLowerCase();
  if(['on','true','1','open','opened','locked'].includes(state))return true;
  if(['off','false','0','closed','unlocked'].includes(state))return false;
  return null;
}
// Accept status sensors from other integrations without confusing 'plugged in' with charging.
// ---------------------------------------------------------------------------
// G6 2026 charging cable: ONE continuous, physically plausible cable.
// Geometry comes from the real on-screen boxes of the car artwork and the
// station photo, so it stays attached at every card width (phone and desktop).
// The path runs station -> car, the direction energy flows.
// Centre-line of the cable pictured in g6/2026/graphite_gray/charging.webp
// (1110x634 px), from the plug's rubber boot down to the floor. The drawn cable
// covers it exactly, so the photo cable and the drawn cable are never doubled.
const XP_G6_CABLE_ART='vehicles/g6/2026/graphite_gray/charging.webp';
const XP_G6_PHOTO_CABLE=Object.freeze([[627,285],[630,291],[634,303],[639,315],[644.5,327],[650,340],[655,352],[663,380],[670,410],[679,435],[684,460],[691,485],[697,503],[703,520],[713,537],[724,550],[745,568],[770,582],[800,593],[839,600]]);
const XP_G6_PHOTO_SIZE=Object.freeze([1110,634]);
const XP_G6_PHOTO_CABLE_WIDTH=10.5;
// Station photo: holster handle, pictured holster cable and floor line
// (fractions of the station image box).
const XP_STATION_HANDLE=Object.freeze([0.305,0.495]);
const XP_STATION_HOLSTER=Object.freeze([0.255,0.60]);
const XP_STATION_TAIL=Object.freeze([0.21,0.70]);
const XP_STATION_FOOT=Object.freeze([0.10,0.99]);
function xpContainBox(box,natural){
  const ar=natural[0]/natural[1];let w=box.width,h=w/ar;
  if(h>box.height){h=box.height;w=h*ar;}
  return {x:box.x+(box.width-w)/2,y:box.y+(box.height-h)/2,width:w,height:h};
}
// Centripetal Catmull-Rom -> cubic Bezier: smooth, no overshoot, no loops.
function xpCableSpline(pts){
  const f=v=>v.toFixed(1);
  const dist=(a,b)=>Math.max(1e-3,Math.sqrt(Math.hypot(b[0]-a[0],b[1]-a[1])));
  let d='M'+f(pts[0][0])+' '+f(pts[0][1]);
  for(let i=0;i<pts.length-1;i++){
    const p1=pts[i],p2=pts[i+1];
    const p0=pts[i-1]||[2*p1[0]-p2[0],2*p1[1]-p2[1]];
    const p3=pts[i+2]||[2*p2[0]-p1[0],2*p2[1]-p1[1]];
    const d1=dist(p0,p1),d2=dist(p1,p2),d3=dist(p2,p3);
    const c1=[0,1].map(k=>p1[k]+(p2[k]-p0[k])*d2/(3*(d1+d2)));
    const c2=[0,1].map(k=>p2[k]-(p3[k]-p1[k])*d2/(3*(d2+d3)));
    d+=' C'+f(c1[0])+' '+f(c1[1])+' '+f(c2[0])+' '+f(c2[1])+' '+f(p2[0])+' '+f(p2[1]);
  }
  return d;
}
// car: on-screen box of the car artwork (already contain-fitted);
// station: on-screen box of the station photo. Same coordinate space.
function xpCableGeometry(car,station){
  const sx=fx=>station.x+station.width*fx,sy=fy=>station.y+station.height*fy;
  const scale=car.width/XP_G6_PHOTO_SIZE[0];
  const width=Math.max(2,XP_G6_PHOTO_CABLE_WIDTH*scale);
  const photo=XP_G6_PHOTO_CABLE.map(([x,y])=>[car.x+x*scale,car.y+car.height*y/XP_G6_PHOTO_SIZE[1]]);
  const tip=photo[photo.length-1],prev=photo[photo.length-2];
  const ul=Math.hypot(tip[0]-prev[0],tip[1]-prev[1])||1,dir=[(tip[0]-prev[0])/ul,(tip[1]-prev[1])/ul];
  // Floor run: leave the photo along its own heading, lie on the floor with a
  // soft sag towards the viewer and reach the station's foot.
  const foot=[sx(XP_STATION_FOOT[0]),sy(XP_STATION_FOOT[1])];
  const span=Math.hypot(foot[0]-tip[0],foot[1]-tip[1]);
  const lead=Math.min(span*0.25,160*scale);
  const p1=[tip[0]+dir[0]*lead,tip[1]+dir[1]*lead];
  const mid=[p1[0]+(foot[0]-p1[0])*0.6,p1[1]+(foot[1]-p1[1])*0.6+span*0.04];
  // Rise: one natural bend up into the pictured holster cable and the handle.
  const carToStation=[...photo,p1,mid,foot,[sx(XP_STATION_TAIL[0]),sy(XP_STATION_TAIL[1])],
    [sx(XP_STATION_HOLSTER[0]),sy(XP_STATION_HOLSTER[1])],[sx(XP_STATION_HANDLE[0]),sy(XP_STATION_HANDLE[1])]];
  // Flush start at the plug's rubber boot: mask a small quad beyond the car end
  // so no cap, highlight or glow is ever drawn over the plug.
  const S=photo[0],nl=Math.hypot(photo[1][0]-S[0],photo[1][1]-S[1])||1;
  const u=[(photo[1][0]-S[0])/nl,(photo[1][1]-S[1])/nl],n=[-u[1],u[0]],r=width*2.2,back=width*3;
  const q=(a,b)=>(S[0]+n[0]*a-u[0]*b).toFixed(1)+','+(S[1]+n[1]*a-u[1]*b).toFixed(1);
  return {
    d:xpCableSpline(carToStation.slice().reverse()),
    floor:xpCableSpline([foot,mid,p1,tip]),
    plugMask:[q(r,0),q(-r,0),q(-r,back),q(r,back)].join(' '),
    width,scale:car.width/462
  };
}
// mode: 'charging' (energy flows, coloured end to end) or 'connected' (black).
function xpCableSvg(g,mode,id){
  const w=g.width,k=g.scale,ch=mode==='charging',o=v=>v.toFixed(2),cyc=120*k;
  const line=(d,stroke,width,extra='')=>'<path d="'+d+'" stroke="'+stroke+'" stroke-width="'+o(width)+'" fill="none"'+extra+'/>';
  return '<defs>'+
    '<filter id="xpcs'+id+'" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="'+o(w*.55)+'"/></filter>'+
    '<filter id="xpcg'+id+'" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="'+o(w*.9)+'"/></filter>'+
    '<filter id="xpcp'+id+'" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="'+o(w*.28)+'" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'+
    '<mask id="xpcm'+id+'" maskUnits="userSpaceOnUse" x="-10000" y="-10000" width="20000" height="20000"><rect x="-10000" y="-10000" width="20000" height="20000" fill="#fff"/><polygon points="'+g.plugMask+'" fill="#000"/></mask>'+
   '</defs><g mask="url(#xpcm'+id+')">'+
    // contact shadow where the cable lies on the floor
    line(g.floor,'#000',w*1.9,' class="xp-cable-shadow" stroke-opacity=".7" stroke-linecap="round" transform="translate(0 '+o(w*.45)+')" filter="url(#xpcs'+id+')"')+
    (ch?line(g.floor,'#00e08f',w*3.2,' class="xp-cable-spill" stroke-opacity=".32" stroke-linecap="round" transform="translate(0 '+o(w*1.6)+')" filter="url(#xpcg'+id+')"')+
        line(g.d,'#00e08f',w*1.9,' class="xp-cable-aura" stroke-opacity=".16" stroke-linecap="round" filter="url(#xpcg'+id+')"'):'')+
    // round cable: dark rim, body, upper mid-tone and a specular line
    line(g.d,ch?'#03301f':'#050607',w,' class="xp-cable-rim" stroke-linecap="butt" stroke-linejoin="round"')+
    line(g.d,ch?'#11c983':'#16191d',w*.78,' class="xp-cable-body" stroke-linecap="butt" stroke-linejoin="round"')+
    line(g.d,ch?'#46eaa9':'#2b3138',w*.36,' stroke-opacity="'+(ch?'.8':'.32')+'" stroke-linecap="round" transform="translate('+o(-w*.1)+' '+o(-w*.14)+')"')+
    line(g.d,ch?'#b9ffe2':'#8a96a3',Math.max(.6,w*.12),' stroke-opacity="'+(ch?'.85':'.3')+'" stroke-linecap="round" transform="translate('+o(-w*.17)+' '+o(-w*.24)+')"')+
    // energy pulses travelling station -> car, only while really charging
    (ch?line(g.d,'#f3fffa',w*.42,' class="xp-cable-pulse" stroke-linecap="round" stroke-dasharray="'+o(18*k)+' '+o(cyc-18*k)+'" style="--xp-cyc:'+o(cyc)+'px" filter="url(#xpcp'+id+')"'):'')+
   '</g>';
}
function xpChargingActive(v){
  const state=String(v??'').trim().toLowerCase().replace(/[ -]+/g,'_');
  if(['on','true','1','charging','charging_now','charging_active','in_progress','active'].includes(state))return true;
  if(['off','false','0','idle','paused','ready','stopped','not_charging','disconnected','plugged_in','connected','complete','finished'].includes(state))return false;
  return null;
}
// Explicit mappings can read an entity state or one of its HA attributes.
// Examples: sensor.vehicle_soc  or  sensor.ev_status|charging_state.
function xpParseEntityMapping(value){
  const text=String(value??'').trim();
  const match=/^([a-z][a-z0-9_]*\.[a-z0-9_]+)(?:\|([A-Za-z_][A-Za-z0-9_]*))?$/.exec(text);
  if(!match)return null;
  if(match[2]&&['__proto__','prototype','constructor'].includes(match[2]))return null;
  return {id:match[1],attribute:match[2]||null};
}
function xpPercent(v){if(v===null||v===undefined||v===''||!Number.isFinite(Number(v)))return null;return Math.max(0,Math.min(100,Number(v)));}
const XP_CATALOG = Object.freeze({"models":[{"id":"G3","name":"G3","start":2018,"end":2021,"shape":"crossover","trim":"catalog"},{"id":"G3i","name":"G3i","start":2021,"end":2023,"shape":"crossover","trim":"catalog"},{"id":"P5","name":"P5","start":2021,"end":2024,"shape":"compact_sedan","trim":"catalog"},{"id":"P7","name":"P7 (Original)","start":2020,"end":2022,"shape":"fastback","trim":"catalog"},{"id":"P7i","name":"P7i","start":2023,"end":2025,"shape":"fastback","trim":"catalog"},{"id":"Next P7","name":"Next P7","start":2025,"end":2026,"shape":"fastback","trim":"catalog"},{"id":"P7+","name":"P7+","start":2024,"end":2026,"shape":"fastback","trim":"catalog"},{"id":"G6","name":"G6","start":2023,"end":2026,"shape":"g6","trim":"catalog"},{"id":"G7","name":"G7","start":2025,"end":2026,"shape":"crossover","trim":"catalog"},{"id":"G9","name":"G9","start":2022,"end":2026,"shape":"suv","trim":"catalog"},{"id":"G9L","name":"G9L","start":2026,"end":2026,"shape":"suv","trim":"catalog"},{"id":"X9","name":"X9","start":2024,"end":2026,"shape":"mpv","trim":"catalog"},{"id":"MONA M03","name":"MONA M03","start":2024,"end":2026,"shape":"compact_sedan","trim":"catalog"},{"id":"L03","name":"L03","start":2026,"end":2026,"shape":"fastback","trim":"catalog"},{"id":"GX","name":"GX","start":2026,"end":2026,"shape":"suv","trim":"catalog"}],"paints":[{"id":"arctic_white","label":"Arctic White","hex":"#F2F4F2"},{"id":"graphite_gray","label":"Graphite Gray","hex":"#66717B"},{"id":"midnight_black","label":"Midnight Black","hex":"#15191F"},{"id":"silver_frost","label":"Silver Frost","hex":"#BCC4C9"},{"id":"stellar_purple","label":"Stellar Purple","hex":"#867592"},{"id":"fiery_orange","label":"Fiery Orange","hex":"#C95D2A"},{"id":"kaitoke_green_matte","label":"Kaitoke Green Matte","hex":"#526F64"},{"id":"jet_black","label":"Jet Black","hex":"#111316"},{"id":"space_gray","label":"Space Gray","hex":"#727A82"},{"id":"lambent_cyan","label":"Lambent Cyan","hex":"#7BAFB2"},{"id":"polar_violet","label":"Polar Violet","hex":"#8D7F9D"},{"id":"matte_gray","label":"Matte Gray","hex":"#777B7E"},{"id":"phantom_purple","label":"Phantom Purple","hex":"#77637F"},{"id":"rock_gray","label":"Rock Gray","hex":"#6F7375"},{"id":"black_edition","label":"Black Edition","hex":"#0D1013"},{"id":"diamond_black","label":"Diamond Black","hex":"#111214"},{"id":"mirror_gray","label":"Mirror Gray","hex":"#8C9194"},{"id":"waving_green","label":"Waving Green","hex":"#667C70"},{"id":"everest_white","label":"Everest White","hex":"#F4F4F1"},{"id":"matte_desert_gold","label":"Matte Desert Gold","hex":"#B5A083"},{"id":"two_tone_gray_silver","label":"Two Tone Grey & Silver","hex":"#8A9298"},{"id":"coral_green","label":"Coral Green","hex":"#75A49C"},{"id":"red","label":"Red","hex":"#A72C35"},{"id":"green","label":"Green","hex":"#476B5C"},{"id":"nebula_white","label":"G7 Nebula White (2025/2026)","hex":"#F0F0EC"},{"id":"starday_gray","label":"G7 Star Day Gray (2025/2026)","hex":"#7B8390"},{"id":"crescent_silver","label":"G7 Crescent Silver (2025/2026)","hex":"#B6BDC4"},{"id":"night_black","label":"G7 Night Black (2025/2026)","hex":"#17191B"},{"id":"cloud_beige","label":"G7 Cloud Beige (2025)","hex":"#BEB4A1"},{"id":"interstellar_green","label":"G7 Interstellar Green (2025)","hex":"#596C63"},{"id":"twilight_purple","label":"G7 Twilight Purple (2026)","hex":"#827690"},{"id":"new_moon_silver","label":"New Moon Silver","hex":"#B3B8BC"},{"id":"rhythm_yellow","label":"Rhythm Yellow","hex":"#E3C449"},{"id":"stellar_green","label":"Stellar Green","hex":"#6A8072"},{"id":"dusk_purple","label":"Dusk Purple","hex":"#86778B"},{"id":"micro_star_gray","label":"Micro Star Gray","hex":"#777D83"},{"id":"starburst_blue","label":"Starburst Blue","hex":"#456B8D"},{"id":"star_red","label":"Star Red","hex":"#A73F40"},{"id":"matte_new_moon_silver","label":"Matte New Moon Silver","hex":"#A7AAAB"},{"id":"star_gray","label":"Star Gray","hex":"#82868A"},{"id":"starlight_beige","label":"Starlight Beige","hex":"#CCBFAA"},{"id":"star_blue","label":"Star Blue","hex":"#6792AC"},{"id":"roland_purple","label":"Roland Purple","hex":"#8C7A99"},{"id":"avocado_green","label":"Avocado Green","hex":"#95B39D"},{"id":"micro_moon_gray","label":"Micro Moon Gray","hex":"#909497"},{"id":"cherry_pink","label":"Cherry Pink","hex":"#E5A6B4"},{"id":"starry_dusk_purple","label":"Starry Dusk Purple","hex":"#806F91"}]});
const XP_MODELS = XP_CATALOG.models;
const XP_PAINTS = XP_CATALOG.paints;
const XP_INTERIORS = Object.freeze([{"id":"dark_gray","label":"Dark Gray","hex":"#40454b","secondary":"#252a30"},{"id":"light_gray","label":"Light Gray","hex":"#d8d9d4","secondary":"#aeb1b4"},{"id":"coffee","label":"Coffee","hex":"#93725b","secondary":"#574338"},{"id":"saddle","label":"Saddle","hex":"#aa704d","secondary":"#724934"},{"id":"meteorite_black","label":"Meteorite Black","hex":"#25272b","secondary":"#121417"},{"id":"tangerine","label":"Tangerine","hex":"#a96a46","secondary":"#6c432d"}]);
const XP_YEAR_GROUPS = Object.freeze({"G3":[{"id":"2018-2021","label":"2018-2021","years":[2018,2019,2020,2021],"trims":[{"id":"long_range","label":"Long Range"},{"id":"market_dependent","label":"Other / market-dependent"}],"colors":["arctic_white","graphite_gray","midnight_black"],"catalog_status":"historic_market_dependent","colors_by_year":{"2018":["arctic_white","graphite_gray","midnight_black"],"2019":["arctic_white","graphite_gray","midnight_black"],"2020":["arctic_white","graphite_gray","midnight_black"],"2021":["arctic_white","graphite_gray","midnight_black"]},"year_palette_sources":{"2018":{"confidence":"provisional_historical","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2019":{"confidence":"provisional_historical","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2020":{"confidence":"provisional_historical","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2021":{"confidence":"provisional_historical","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"G3i":[{"id":"2021-2023","label":"2021-2023","years":[2021,2022,2023],"trims":[{"id":"long_range","label":"Long Range"},{"id":"market_dependent","label":"Other / market-dependent"}],"colors":["arctic_white","graphite_gray","midnight_black","coral_green"],"catalog_status":"historic_market_dependent","colors_by_year":{"2021":["arctic_white","graphite_gray","midnight_black","coral_green"],"2022":["arctic_white","graphite_gray","midnight_black","coral_green"],"2023":["arctic_white","graphite_gray","midnight_black","coral_green"]},"year_palette_sources":{"2021":{"confidence":"provisional_historical","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2022":{"confidence":"provisional_historical","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2023":{"confidence":"provisional_historical","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"P5":[{"id":"2021-2024","label":"2021-2024","years":[2021,2022,2023,2024],"trims":[{"id":"standard","label":"Standard / market-dependent"},{"id":"max","label":"Max / market-dependent"}],"colors":["arctic_white","graphite_gray","midnight_black"],"catalog_status":"historic_market_dependent","colors_by_year":{"2021":["arctic_white","graphite_gray","midnight_black"],"2022":["arctic_white","graphite_gray","midnight_black"],"2023":["arctic_white","graphite_gray","midnight_black"],"2024":["arctic_white","graphite_gray","midnight_black"]},"year_palette_sources":{"2021":{"confidence":"provisional_historical","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2022":{"confidence":"provisional_historical","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2023":{"confidence":"provisional_historical","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2024":{"confidence":"provisional_historical","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"P7":[{"id":"2020-2022","label":"2020-2022","years":[2020,2021,2022],"trims":[{"id":"rwd_super_long_range","label":"RWD Super Long Range"},{"id":"awd_high_performance","label":"4WD High Performance"},{"id":"wing_edition","label":"Wing Edition"}],"colors":["arctic_white","jet_black","space_gray","red","green"],"catalog_status":"official_global","colors_by_year":{"2020":["arctic_white","jet_black","space_gray","red","green"],"2021":["arctic_white","jet_black","space_gray","red","green"],"2022":["arctic_white","jet_black","space_gray","red","green"]},"year_palette_sources":{"2020":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2021":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2022":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"P7i":[{"id":"2023-2025","label":"2023-2025","years":[2023,2024,2025],"trims":[{"id":"rwd_long_range","label":"RWD Long Range"},{"id":"awd_performance","label":"AWD Performance"},{"id":"wing_edition","label":"Wing Edition / market-dependent"}],"colors":["arctic_white","jet_black","space_gray","silver_frost","kaitoke_green_matte","starry_dusk_purple","star_blue"],"catalog_status":"official_global","colors_by_year":{"2023":["arctic_white","jet_black","space_gray","silver_frost","kaitoke_green_matte"],"2024":["arctic_white","jet_black","space_gray","silver_frost","kaitoke_green_matte","starry_dusk_purple","star_blue"],"2025":["arctic_white","jet_black","space_gray","silver_frost","kaitoke_green_matte"]},"year_palette_sources":{"2023":{"confidence":"international_baseline","source":"https://www.xpeng.com/model/p7","notes":"International P7i colour names; market dependent."},"2024":{"confidence":"manufacturer_reported","source":"https://www.xiaopeng.com/news/company_news/5267.html","notes":"Starry Dusk Purple and Star Blue introduced in 2024 Wing Edition; trim selection remains display-only."},"2025":{"confidence":"baseline_unverified","source":"https://www.xpeng.com/model/p7","notes":"Baseline palette only; 2024 limited paints not asserted for 2025."}}}],"Next P7":[{"id":"2025","label":"2025","years":[2025],"trims":[{"id":"market_dependent","label":"Variant / market-dependent"}],"colors":["new_moon_silver","rhythm_yellow","stellar_green","dusk_purple","micro_star_gray","starburst_blue"],"catalog_status":"official_cn_launch","source_url":"https://www.xiaopeng.com/news/company_news/5489.html","market":"China","artwork_status":"pending_model_specific_views","colors_by_year":{"2025":["new_moon_silver","rhythm_yellow","stellar_green","dusk_purple","micro_star_gray","starburst_blue"]},"year_palette_sources":{"2025":{"confidence":"inherited_group_market_specific","source":"https://www.xiaopeng.com/news/company_news/5489.html","notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}},{"id":"2026","label":"2026","years":[2026],"trims":[{"id":"market_dependent","label":"Variant / market-dependent"}],"colors":["new_moon_silver","rhythm_yellow","stellar_green","dusk_purple","micro_star_gray","starburst_blue","night_black","nebula_white","star_red","matte_new_moon_silver"],"catalog_status":"official_cn_configurator","source_url":"https://www.xiaopeng.com/p7n/configuration.html","market":"China","artwork_status":"pending_model_specific_views","colors_by_year":{"2026":["new_moon_silver","rhythm_yellow","stellar_green","dusk_purple","micro_star_gray","starburst_blue","night_black","nebula_white","star_red","matte_new_moon_silver"]},"year_palette_sources":{"2026":{"confidence":"inherited_group_market_specific","source":"https://www.xiaopeng.com/p7n/configuration.html","notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"P7+":[{"id":"2024-2026","label":"2024-2026","years":[2024,2025,2026],"trims":[{"id":"rwd_standard_range","label":"RWD Standard Range"},{"id":"rwd_long_range","label":"RWD Long Range"},{"id":"awd_performance","label":"AWD Performance"}],"colors":["arctic_white","graphite_gray","midnight_black","silver_frost","stellar_purple"],"catalog_status":"official_global","colors_by_year":{"2024":["arctic_white","graphite_gray","midnight_black","silver_frost","stellar_purple"],"2025":["arctic_white","graphite_gray","midnight_black","silver_frost","stellar_purple"],"2026":["arctic_white","graphite_gray","midnight_black","silver_frost","stellar_purple"]},"year_palette_sources":{"2024":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2025":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2026":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"G6":[{"id":"2023-2025","label":"2023-2025","years":[2023,2024,2025],"trims":[{"id":"rwd_standard_range","label":"RWD Standard Range"},{"id":"rwd_long_range","label":"RWD Long Range"},{"id":"awd_performance","label":"AWD Performance"}],"colors":["arctic_white","graphite_gray","midnight_black","silver_frost","fiery_orange"],"interiors":["dark_gray","light_gray"],"catalog_status":"official_global","colors_by_year":{"2023":["arctic_white","graphite_gray","midnight_black","silver_frost","fiery_orange"],"2024":["arctic_white","graphite_gray","midnight_black","silver_frost","fiery_orange"],"2025":["arctic_white","graphite_gray","midnight_black","silver_frost","fiery_orange"]},"year_palette_sources":{"2023":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2024":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2025":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}},{"id":"2026","label":"2026","years":[2026],"trims":[{"id":"core_rwd","label":"Core RWD"},{"id":"core_plus_rwd","label":"Core+ RWD"},{"id":"core_performance_awd","label":"Core Performance AWD"},{"id":"black_edition","label":"Black Edition"}],"colors":["arctic_white","graphite_gray","midnight_black","silver_frost","stellar_purple","black_edition"],"interiors":["dark_gray","light_gray"],"catalog_status":"official_global","colors_by_year":{"2026":["arctic_white","graphite_gray","midnight_black","silver_frost","stellar_purple","black_edition"]},"year_palette_sources":{"2026":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"G7":[{"id":"2025","label":"2025","years":[2025],"trims":[{"id":"market_dependent","label":"Variant / market-dependent"}],"colors":["starday_gray","crescent_silver","cloud_beige","interstellar_green","night_black","nebula_white"],"catalog_status":"official_cn","colors_by_year":{"2025":["starday_gray","crescent_silver","cloud_beige","interstellar_green","night_black","nebula_white"]},"year_palette_sources":{"2025":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}},{"id":"2026","label":"2026","years":[2026],"trims":[{"id":"market_dependent","label":"Variant / market-dependent"}],"colors":["twilight_purple","starday_gray","crescent_silver","night_black","nebula_white"],"catalog_status":"official_cn","colors_by_year":{"2026":["twilight_purple","starday_gray","crescent_silver","night_black","nebula_white"]},"year_palette_sources":{"2026":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"G9":[{"id":"2022-2024","label":"2022-2024","years":[2022,2023,2024],"trims":[{"id":"rwd_standard_range","label":"RWD Standard Range"},{"id":"rwd_long_range","label":"RWD Long Range"},{"id":"awd_performance","label":"AWD Performance"}],"colors":["arctic_white","graphite_gray","midnight_black","silver_frost","kaitoke_green_matte"],"catalog_status":"official_global","colors_by_year":{"2022":["arctic_white","graphite_gray","midnight_black","silver_frost","kaitoke_green_matte"],"2023":["arctic_white","graphite_gray","midnight_black","silver_frost","kaitoke_green_matte"],"2024":["arctic_white","graphite_gray","midnight_black","silver_frost","kaitoke_green_matte"]},"year_palette_sources":{"2022":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2023":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2024":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}},{"id":"2025-2026","label":"2025-2026","years":[2025,2026],"trims":[{"id":"rwd_standard_range","label":"RWD Standard Range"},{"id":"rwd_long_range","label":"RWD Long Range"},{"id":"awd_performance","label":"AWD Performance"},{"id":"black_edition","label":"Black Edition"}],"colors":["arctic_white","graphite_gray","midnight_black","silver_frost","kaitoke_green_matte","black_edition"],"interiors":["dark_gray","coffee","saddle","light_gray"],"catalog_status":"official_global","colors_by_year":{"2025":["arctic_white","graphite_gray","midnight_black","silver_frost","kaitoke_green_matte","black_edition"],"2026":["arctic_white","graphite_gray","midnight_black","silver_frost","kaitoke_green_matte","black_edition"]},"year_palette_sources":{"2025":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2026":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"G9L":[{"id":"2026","label":"2026","years":[2026],"trims":[{"id":"awd_performance_ultra_6","label":"6-seater AWD Performance Ultra"},{"id":"rwd_long_range_ultra_7","label":"7-seater RWD Long Range Ultra"},{"id":"awd_performance_ultra_7","label":"7-seater AWD Performance Ultra"}],"colors":["arctic_white","diamond_black","mirror_gray","waving_green"],"interiors":["meteorite_black","tangerine"],"catalog_status":"official_global","colors_by_year":{"2026":["arctic_white","diamond_black","mirror_gray","waving_green"]},"year_palette_sources":{"2026":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"X9":[{"id":"2024-2025","label":"2024-2025","years":[2024,2025],"trims":[{"id":"fwd_long_range","label":"FWD Long Range"},{"id":"awd_performance","label":"AWD Performance"}],"colors":["arctic_white","midnight_black","silver_frost","matte_gray"],"catalog_status":"official_global","colors_by_year":{"2024":["arctic_white","midnight_black","silver_frost","matte_gray"],"2025":["arctic_white","midnight_black","silver_frost","matte_gray"]},"year_palette_sources":{"2024":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2025":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}},{"id":"2026","label":"2026","years":[2026],"trims":[{"id":"fwd_standard_range","label":"FWD Standard Range"},{"id":"fwd_long_range","label":"FWD Long Range"},{"id":"awd_performance","label":"AWD Performance"}],"colors":["arctic_white","midnight_black","silver_frost","matte_gray","lambent_cyan","polar_violet"],"interiors":["meteorite_black","coffee"],"catalog_status":"official_global","colors_by_year":{"2026":["arctic_white","midnight_black","silver_frost","matte_gray","lambent_cyan","polar_violet"]},"year_palette_sources":{"2026":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"MONA M03":[{"id":"2024-2025","label":"2024-2025","years":[2024,2025],"trims":[{"id":"market_dependent","label":"Variant / market-dependent"}],"colors":["night_black","nebula_white","star_gray","starlight_beige","star_blue"],"catalog_status":"official_cn_launch_baseline","source_url":"https://bbs.xiaopeng.com/article/2764153","market":"China","artwork_status":"pending_model_specific_views","colors_by_year":{"2024":["night_black","nebula_white","star_gray","starlight_beige","star_blue"],"2025":["night_black","nebula_white","star_gray","starlight_beige","star_blue"]},"year_palette_sources":{"2024":{"confidence":"inherited_group_market_specific","source":"https://bbs.xiaopeng.com/article/2764153","notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."},"2025":{"confidence":"inherited_group_market_specific","source":"https://bbs.xiaopeng.com/article/2764153","notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}},{"id":"2026","label":"2026","years":[2026],"trims":[{"id":"market_dependent","label":"Variant / market-dependent"}],"colors":["roland_purple","avocado_green","micro_moon_gray","night_black","nebula_white","starlight_beige","cherry_pink"],"catalog_status":"official_cn_configurator","source_url":"https://www.xiaopeng.com/m03_2026.html","market":"China","artwork_status":"pending_model_specific_views","colors_by_year":{"2026":["roland_purple","avocado_green","micro_moon_gray","night_black","nebula_white","starlight_beige","cherry_pink"]},"year_palette_sources":{"2026":{"confidence":"inherited_group_market_specific","source":"https://www.xiaopeng.com/m03_2026.html","notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"L03":[{"id":"2026","label":"2026","years":[2026],"trims":[{"id":"rwd_standard_range","label":"RWD Standard Range"},{"id":"rwd_long_range","label":"RWD Long Range"},{"id":"awd_performance","label":"AWD Performance"},{"id":"awd_performance_ultra","label":"AWD Performance Ultra"},{"id":"reev","label":"REEV / Range Extender"}],"colors":["arctic_white","midnight_black","silver_frost","rock_gray","phantom_purple","black_edition"],"interiors":["dark_gray","light_gray"],"catalog_status":"official_global","colors_by_year":{"2026":["arctic_white","midnight_black","silver_frost","rock_gray","phantom_purple","black_edition"]},"year_palette_sources":{"2026":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}],"GX":[{"id":"2026","label":"2026","years":[2026],"trims":[{"id":"preorder","label":"Pre-order / market-dependent"}],"colors":["diamond_black","everest_white","matte_desert_gold","graphite_gray","two_tone_gray_silver"],"catalog_status":"official_regional","colors_by_year":{"2026":["diamond_black","everest_white","matte_desert_gold","graphite_gray","two_tone_gray_silver"]},"year_palette_sources":{"2026":{"confidence":"inherited_group_market_specific","source":null,"notes":"Inherits group palette. Factory paint availability for this individual year/market not independently verified."}}}]});
const XP_ALIASES={space_grey:'space_gray',space_gray:'space_gray',graphite_grey:'graphite_gray',jet_black:'jet_black',black:'dark_gray',dark:'dark_gray',light_grey:'light_gray',white:'light_gray'};
function xpAppearanceId(v,kind='color'){
 const k=String(v??'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
 if(kind==='interior'&&k==='black')return 'dark_gray';
 if(kind==='interior'&&k==='white')return 'light_gray';
 if(kind==='color'&&k==='black')return 'midnight_black';
 if(kind==='color'&&k==='white')return 'arctic_white';
 return XP_ALIASES[k]||k;
}
function xpModel(model){return XP_MODELS.find(m=>m.id===model)||XP_MODELS.find(m=>m.id==='G6');}
function xpAllowedModels(){return [...XP_MODELS].sort((a,b)=>Math.max(...xpAllowedYearGroups(b.id).flatMap(g=>g.years))-Math.max(...xpAllowedYearGroups(a.id).flatMap(g=>g.years))||a.name.localeCompare(b.name));}
function xpAllowedYearGroups(model){return XP_YEAR_GROUPS[String(model)]||[];}
function xpYearGroupFor(model,value){
 const groups=xpAllowedYearGroups(model);if(!groups.length)return null;
 const raw=String(value??'').trim();
 return groups.find(g=>g.id===raw)||groups.find(g=>g.years.includes(Number(raw)))||groups[groups.length-1];
}
function xpAllowedYears(model){
 const years=new Set(xpAllowedYearGroups(model).flatMap(g=>g.years));
 return [...years].sort((a,b)=>b-a).map(year=>({id:String(year),label:String(year)}));
}
function xpYearGroupChoices(model){
 return [...xpAllowedYearGroups(model)].sort((a,b)=>Math.max(...b.years)-Math.max(...a.years))
  .map(g=>({id:g.id,label:g.id.replace('-', '–')+(model==='G6'?(g.id==='2026'?' · Facelift':' · Original G6'):'')}));
}
function xpYearNeedsSpecificChoice(model,year){
 const g=xpYearGroupFor(model,year);
 return Boolean(g&&g.years.length>1&&new Set(g.years.map(y=>JSON.stringify(g.colors_by_year?.[String(y)]||g.colors))).size>1);
}
function xpYearsWithinGroup(model,year){
 const g=xpYearGroupFor(model,year);
 return g?[...g.years].sort((a,b)=>b-a).map(y=>({id:String(y),label:String(y)})):[];
}
function xpAllowedTrims(model,year){return xpYearGroupFor(model,year)?.trims||[{id:'market_dependent',label:'Variant / market-dependent'}];}
function xpAllowedPaints(model,year){
 const group=xpYearGroupFor(model,year),raw=String(year??'');
 const byYear=group?.colors_by_year;
 const ids=byYear&&Object.prototype.hasOwnProperty.call(byYear,raw)?byYear[raw]:byYear?group.colors.filter(id=>group.years.every(y=>byYear[String(y)]?.includes(id))):group?.colors||[];
 return ids.map(id=>XP_PAINTS.find(p=>p.id===id)).filter(Boolean);
}
function xpAllowedInteriors(model,year){
 const ids=xpYearGroupFor(model,year)?.interiors||['dark_gray','light_gray'];
 return ids.map(id=>XP_INTERIORS.find(p=>p.id===id)).filter(Boolean);
}
function xpIsVerifiedPalette(model,year){return Boolean(xpYearGroupFor(model,year)?.catalog_status?.startsWith('official'));}
function xpNormalizeAppearance(value){
 const v=value||{};
 const incoming=String(v.model??'G6').replace(/^XPENG\s+/i,'').trim();
 const mdl=XP_MODELS.some(m=>m.id===incoming)?incoming:'G6';
 const group=xpYearGroupFor(mdl,v.year)||xpAllowedYearGroups(mdl)[0];
 const rawYear=String(v.year??'');
 const availableYears=xpAllowedYears(mdl).map(x=>x.id);
  const yr=availableYears.includes(rawYear)||xpAllowedYearGroups(mdl).some(g=>g.id===rawYear)?rawYear:(availableYears[0]||'2026');
 const trims=xpAllowedTrims(mdl,yr),requestedTrim=String(v.trim??'');
 const trim=trims.some(x=>x.id===requestedTrim)?requestedTrim:(trims[0]?.id||'market_dependent');
 const paints=xpAllowedPaints(mdl,yr),requestedPaint=xpAppearanceId(v.color);
 const color=paints.some(x=>x.id===requestedPaint)?requestedPaint:(paints[0]?.id||'arctic_white');
 const interiors=xpAllowedInteriors(mdl,yr),requestedInterior=xpAppearanceId(v.interior,'interior');
 const interior=interiors.some(x=>x.id===requestedInterior)?requestedInterior:(interiors[0]?.id||'dark_gray');
 return {...v,year:yr,model:mdl,trim,color,interior};
}
function xpAssetModel(model){return String(model).toLowerCase().replace(/\s+/g,'_').replace(/\+/g,'_plus').replace(/[^a-z0-9_]/g,'');}
const XP_ARTWORK_INDEX = new Set(["vehicles/g6/2023-2025/arctic_white/charging.webp","vehicles/g6/2023-2025/arctic_white/front.webp","vehicles/g6/2023-2025/arctic_white/top.webp","vehicles/g6/2023-2025/fiery_orange/charging.webp","vehicles/g6/2023-2025/fiery_orange/front.webp","vehicles/g6/2023-2025/fiery_orange/top.webp","vehicles/g6/2023-2025/graphite_gray/charging.webp","vehicles/g6/2023-2025/graphite_gray/front.webp","vehicles/g6/2023-2025/graphite_gray/top.webp","vehicles/g6/2023-2025/midnight_black/charging.webp","vehicles/g6/2023-2025/midnight_black/front.webp","vehicles/g6/2023-2025/midnight_black/top.webp","vehicles/g6/2023-2025/silver_frost/charging.webp","vehicles/g6/2023-2025/silver_frost/front.webp","vehicles/g6/2023-2025/silver_frost/top.webp","vehicles/g6/2026/arctic_white/charging.webp","vehicles/g6/2026/arctic_white/front.webp","vehicles/g6/2026/arctic_white/top.webp","vehicles/g6/2026/graphite_gray/charging.webp","vehicles/g6/2026/graphite_gray/front.webp","vehicles/g6/2026/graphite_gray/top.webp","vehicles/g6/2026/midnight_black/charging.webp","vehicles/g6/2026/midnight_black/front.webp","vehicles/g6/2026/midnight_black/top.webp","vehicles/g6/2026/silver_frost/charging.webp","vehicles/g6/2026/silver_frost/front.webp","vehicles/g6/2026/silver_frost/top.webp","vehicles/g6/2026/stellar_purple/charging.webp","vehicles/g6/2026/stellar_purple/front.webp","vehicles/g6/2026/stellar_purple/top.webp","vehicles/g7/2025/cloud_beige/charging.webp","vehicles/g7/2025/cloud_beige/front.webp","vehicles/g7/2025/cloud_beige/top.webp","vehicles/g7/2025/crescent_silver/charging.webp","vehicles/g7/2025/crescent_silver/front.webp","vehicles/g7/2025/crescent_silver/top.webp","vehicles/g7/2025/interstellar_green/charging.webp","vehicles/g7/2025/interstellar_green/front.webp","vehicles/g7/2025/interstellar_green/top.webp","vehicles/g7/2025/nebula_white/charging.webp","vehicles/g7/2025/nebula_white/front.webp","vehicles/g7/2025/nebula_white/top.webp","vehicles/g7/2025/night_black/charging.webp","vehicles/g7/2025/night_black/front.webp","vehicles/g7/2025/night_black/top.webp","vehicles/g7/2025/starday_gray/charging.webp","vehicles/g7/2025/starday_gray/front.webp","vehicles/g7/2025/starday_gray/top.webp","vehicles/g9/2025-2026/arctic_white/charging.webp","vehicles/g9/2025-2026/arctic_white/front.webp","vehicles/g9/2025-2026/arctic_white/top.webp","vehicles/g9/2025-2026/graphite_gray/charging.webp","vehicles/g9/2025-2026/graphite_gray/front.webp","vehicles/g9/2025-2026/graphite_gray/top.webp","vehicles/g9/2025-2026/kaitoke_green_matte/charging.webp","vehicles/g9/2025-2026/kaitoke_green_matte/front.webp","vehicles/g9/2025-2026/kaitoke_green_matte/top.webp","vehicles/g9/2025-2026/midnight_black/charging.webp","vehicles/g9/2025-2026/midnight_black/front.webp","vehicles/g9/2025-2026/midnight_black/top.webp","vehicles/g9/2025-2026/silver_frost/charging.webp","vehicles/g9/2025-2026/silver_frost/front.webp","vehicles/g9/2025-2026/silver_frost/top.webp","vehicles/p7i/2023-2025/arctic_white/front.webp"]);
const XP_ILLUSTRATIVE_ARTWORK_INDEX = new Set(["vehicles/g6/2023-2025/arctic_white/charging.webp","vehicles/g6/2023-2025/arctic_white/front.webp","vehicles/g6/2023-2025/arctic_white/top.webp","vehicles/g6/2023-2025/fiery_orange/charging.webp","vehicles/g6/2023-2025/fiery_orange/front.webp","vehicles/g6/2023-2025/fiery_orange/top.webp","vehicles/g6/2023-2025/graphite_gray/charging.webp","vehicles/g6/2023-2025/graphite_gray/front.webp","vehicles/g6/2023-2025/graphite_gray/top.webp","vehicles/g6/2023-2025/midnight_black/charging.webp","vehicles/g6/2023-2025/midnight_black/front.webp","vehicles/g6/2023-2025/midnight_black/top.webp","vehicles/g6/2023-2025/silver_frost/charging.webp","vehicles/g6/2023-2025/silver_frost/front.webp","vehicles/g6/2023-2025/silver_frost/top.webp","vehicles/g7/2025/cloud_beige/charging.webp","vehicles/g7/2025/cloud_beige/front.webp","vehicles/g7/2025/cloud_beige/top.webp","vehicles/g7/2025/crescent_silver/charging.webp","vehicles/g7/2025/crescent_silver/front.webp","vehicles/g7/2025/crescent_silver/top.webp","vehicles/g7/2025/interstellar_green/charging.webp","vehicles/g7/2025/interstellar_green/front.webp","vehicles/g7/2025/interstellar_green/top.webp","vehicles/g7/2025/nebula_white/charging.webp","vehicles/g7/2025/nebula_white/front.webp","vehicles/g7/2025/nebula_white/top.webp","vehicles/g7/2025/night_black/charging.webp","vehicles/g7/2025/night_black/front.webp","vehicles/g7/2025/night_black/top.webp","vehicles/g7/2025/starday_gray/charging.webp","vehicles/g7/2025/starday_gray/front.webp","vehicles/g7/2025/starday_gray/top.webp","vehicles/g9/2025-2026/arctic_white/charging.webp","vehicles/g9/2025-2026/arctic_white/front.webp","vehicles/g9/2025-2026/arctic_white/top.webp","vehicles/g9/2025-2026/graphite_gray/charging.webp","vehicles/g9/2025-2026/graphite_gray/front.webp","vehicles/g9/2025-2026/graphite_gray/top.webp","vehicles/g9/2025-2026/kaitoke_green_matte/charging.webp","vehicles/g9/2025-2026/kaitoke_green_matte/front.webp","vehicles/g9/2025-2026/kaitoke_green_matte/top.webp","vehicles/g9/2025-2026/midnight_black/charging.webp","vehicles/g9/2025-2026/midnight_black/front.webp","vehicles/g9/2025-2026/midnight_black/top.webp","vehicles/g9/2025-2026/silver_frost/charging.webp","vehicles/g9/2025-2026/silver_frost/front.webp","vehicles/g9/2025-2026/silver_frost/top.webp","vehicles/p7i/2023-2025/arctic_white/front.webp"]);
function xpVehicleAssetPath(a,view){
 if(!['front','charging','top'].includes(view))return null;
 const group=xpYearGroupFor(a.model,a.year);
 return group?'vehicles/'+xpAssetModel(a.model)+'/'+group.id+'/'+a.color+'/'+view+'.webp':null;
}
const XP_ARTWORK_REF = 'v1.0.19';
const XP_SCENE_BACKGROUND = `https://raw.githubusercontent.com/matanmesika/xpeng-vehicle-card/${XP_ARTWORK_REF}/assets/xpeng-approved-lakeside-background.webp`;
const XP_HACS_BASE='/hacsfiles/xpeng-vehicle-card/';
// Owner-approved photorealistic charger art, kept self-contained for manual JS installations.
const XP_STATION_PHOTO='data:image/webp;base64,UklGRjwJAABXRUJQVlA4WAoAAAAQAAAAWwAA/wAAQUxQSCUCAAABoAXbtmnbGXPfZ9u2bdv2v23b/LJt27Ztv9h2cs4eI07OPivGjYgJQADNDG42MwOQJHWaSKYs2jhxFJiZAchZtsqsI4cOR/DglcddEgTMDEBM3ORNu+955ZWvFOmXOsYLkJkBKbPkGbRo1SshXxIj7OtkDlhggHilGyy+eOVjSSKpiPPjmekQ1IRtB42/+d7XkkhSQaQ+mZ4qGIZ0hxWWRCq41P3CsGCkPUqfVKCpB4FJd5RUwKmHgUl9RO6ymvecZeZNJeWuGfq7xHSHIdFcl9V85LIOn7ms/aexkyrkLunl+gZ3hZcngbmK2pHMZdtj/fdfGx2c1tZhSDLuK2cZCt4S5azCD2P995uQ3GlJXXazisMYHu4ukSNj/fePCysSPRYpM0PBB9EyHPDMfjUzMyQu1PqFopL+nOJZATP7VcwAL17F8bdf+SY6pPeebW2fwQPMfoGZGSx1noHzboYUzXx/08zayQD70R8zAMjcZvuljyWR0UNJfLK4bon4+EkzIG6Shr03vUeJpKKapEJv3xzdq23q+AnjAECiopPWPwlTpFxISaHwm5tXrGpjyN9g1M0vJJJyJUlK0jTPG/Lu5xJJuZQkfU72UOGmfLmYmuIh1UHRYdspF9PnZA8x7d5yEEVpmmco/ZLoGEr68tiCFgYUv0mfTvX15atn+xSMGwMg4eiQ3Bq+PbNygRj80FBq4pTJU1w6tlwiwMzwo+a51QAz/BAAVlA4IPAGAAAQIgCdASpcAAABPtVkqE+oJaOqJbPMoUAaiWduRZTwyI/+ffTa2ALABz/A5RnEdcAdNbMunHegB+gHW719Ah/NZrZ84BbGkA9GnRd9ZFtxQ7Kff/MYVkmo60N+tuFac/P0ITWNKT0sQIAUHBfiJAXX2zk2FXkFiQjwLHPgu5lOOqGYwKzQ6LkPDR36UkaXDemQdRdu9x3r1Fw6fqHBfXNw8VJbh3fCCMYum/bdoqNgmLeVL7ZcgJZwczsivBKE9oTAe3VbNLA1SxGQvz1OIc9N9/uu4HoUKbyHb+DZXQWUOcocrRpNl5q1g7F2x4AvN0Roz4OxKXLVFU+XfTNChIWlyFO+vBCHQF9ewlSq6ZmaqYf1qJmG9BQyAAD+93r1/XXPAkV5N7+QgUrLknS2WnEtDyfYb+Mribx6s7IoS22J+1dYNAqxpoGIP+8Eq1R0XUf6cd0bklHGy86KuE8xMirUBSAMmn++HpSJ8X/bX34cByXrFCkoTZ/sjCJyPdgE5CPLPRK1gndGyqf7t8xuGrfudV/D+SXp9TSoUmJA4KHb6Gvq3HHJo0BsKG0OrxbTAtZODXG5v/b88ELBYZHPSbkfmrtZG/oxioWntx//2zSINix/uYlma7Cvp8dAXC5GKEqfZH2gKdWwpY7kKBdETGrG8af40k0dyleSqrIER9aw4vBTAzQk56XIXNG5fO2742+O8Fmbvq6RnzwRcCQ6lNb8W6ytpPVEDvzp07unWM6JnXpXqcm3CyVxBw9hbOw5j1CqfxW2+emxMOhEY/sSPHcG7nx0afzViT5K+r3aoXdhDh+5w8aJv6xemoDJbrPx5FhtHcNC0RByCGqu2oZL9OuSoa2I6udsGoRSc95/alV1r/FD+BFRTYO4+1uRff2FqHGqGbryfRiJ6fIEnJtfZGXKmVWiR29fljGX7GbAjn7rVk4/WuWicLXy6djdUzTteaW15I8vDUvtJz7nfC8GiyuBC6ypKWdgeSFXulM5nbEpOA9iFaEhZR0eN49j8ZHdiC9IiNbGPG1F64ja+XxgqUDTZyEGhGqGnOvZhqL08uKkiRDsVwAOnY07u7+Eik7/GH82XB6Z4fG0RrXjhw9pQy40orzalBqr1ZCA+EzxP0YQOIdeGlh0IGkKBx4xZf52Z99yimCwTUvxLrammgcWAPyonxYuLbdBddaVZ9Cmr0qYrhve3RCOkTEOLdcwoO45v3/ratSqNS8rRQEEQWWy9D8Ts2rcc7TzwHUnlGl3uXgiVZz05O78UKL9Bdu3rGHBm79eZgOTBOTzYLZ/xOi07/81mVkdRv8aqqsOPKkCBptqhLiEZrHrzEli56lh+pXaZEhxW2RfGw2WJF+lBkxEjVOWCbeNkAGzcQilMPJod6fXlq2xDGUgmZFunPFfh1GYRjglq6kLjS0tlqrO9zTmrx2yhn9/jUaDmICiNR6KYh/BDCmoC7/3BQTP7zitgzc5273Eb5xFFOFnDlTdU0KW5CkmUpS14YwmVzTO15GF01aP7pJFhqs3KQpZnpDkGfn4W/3c4hyIMfAegYR3vTr1VEwppp4xegM7ZRdPyopV4V32PsYwww0UFTzdSqeSWZixYk9iTVZPQTAJCVa2lKL4ii2qN6SjtnsJ9XP2YUi4vcGSpeQ9KGlbkDv+6lKXzQL/+lZp48UDO2fXQYVHu9UJjHhp8MWtaqjoSQmDhmy5xZaD51SVidHABp7EWPVgX+rp6XOPcqGST9287mcVvIg/k5rJLCa3bISn9V8qA5f0z117QNCEFvJgnhxJlFk775ailD8WyoQzmcWi87J77cGlrNvR1zEb87uXhJnwULWbvQDppoQLWR9MgL4MRbn7rRY5YBss8NMNUNYQn39pqQeBJqDL6hA/BWu7537XyLFwLuFX/oIX45tYhSsAa/+VcpQds57k719Ku3vFbdcKEFDDW2KwL6j1CCE1k/KF4pi1SGuF+CouKdeyWq9iUbPxiLaRAopOsqKrMwjkr1OakVgiPgflUJEpQbzn9sOSo3SJ9kV5oI1YsUgb9fwRWjDM6YV0jeH6XaDXt8rpNZc+MgGIX6YmBNjsLOeCbU7Io6Kh6l2zOjOKArs6Qx9xMpH//4Pr1AlT2FrEnVpfZN29CXEETqHOyBvhijf3BXCQeBfxoY3fRuemeeKWiQxT8POSMODM2zL/cHcRt9Q7KgbJzLOmxQodPkADwaMxxEhEQ2U5luW6uweRZlnE0aKxP5gsJlblKZWxZWXDzHZyXR7f9xD3xwP7SBKpNp0+9ZZoeWi7y4D0xdEmpCfvxW1jNcW6PNVhDf34d/dpxxaq86HTJsiLyunaDcoFYQX6QC91a1dzZFER1P7W+ymaMNuBmqnXON10AAA=';
function xpPackagedUrl(relative){return `https://raw.githubusercontent.com/matanmesika/xpeng-vehicle-card/${XP_ARTWORK_REF}/assets/${relative}`;}
function xpLocalArtworkPath(value){return typeof value==='string'&&/^\/(?:local|hacsfiles)\/[a-zA-Z0-9/_\-.]+$/.test(value);}
const XP_CSS = "__XPENG_STYLES_FROM_THEME__";
// Retain legacy manual entity mapping for older YAML; new configs are automatic.
function xpSensorMappingMode(cfg,profile){
 const mode=profile?.sensor_mapping_mode??cfg?.sensor_mapping_mode;
 if(mode==='auto'||mode==='manual')return mode;
 return Object.keys(profile?.entities||{}).length||Object.keys(cfg?.entities||{}).length?'manual':'auto';
}
class XpengVehicleCard extends HTMLElement{
 constructor(){
  super();this.attachShadow({mode:'open'});this._config={};this._hass=null;this._view='overview';this._expanded=false;this._vehicleIndex=0;this._infoOpen=false;this._tireOpen=false;this._failedArtwork=new Set();this._xpNavStack=[];this._xpMapElement=null;this._xpMapEntityId=null;this._xpTogglePending=Object.create(null);
  this.shadowRoot.addEventListener('error',ev=>{
      const img=ev.target;
      if(!img?.matches?.('img[data-car-art],img[data-top-art],img[data-cabin-art]'))return;
      const failed=img.getAttribute('src');
      if(!failed||this._failedArtwork.has(failed))return;
      this._failedArtwork.add(failed);
      this.render();
    },true);
   this.shadowRoot.addEventListener('click',ev=>{
    const b=ev.target?.closest?.('button');
    // Outside a modal, return to Home regardless of the nested navigation stack.
    const modal=this.shadowRoot?.querySelector?.('.xp-ux-modal');
    const outside=!!this._xpPanel&&!!modal&&!ev.composedPath().includes(modal);
    if(outside&&!b?.hasAttribute('data-xp-more')&&!b?.hasAttribute('data-meta-toggle')){
      this.xpBackToHome();return;
    }
    if(!b)return;
     
     if(b.hasAttribute('data-xp-close')){this.xpBackPanel();return;}
     if(b.hasAttribute('data-xp-home')){this.xpBackToHome();return;}
     if(b.hasAttribute('data-xp-page')){this.xpNavigatePanel(b.dataset.xpPage);return;}
     if(b.hasAttribute('data-xp-cycle')){this.xpCycleSeat(b.dataset.xpCycle);return;}
      
     if(b.hasAttribute('data-xp-open')){
       const action=b.dataset.xpOpen;
       if(['climate','port','doors','windows','trunk','map','maintenance','charge_controls','charge_schedule'].includes(action)){
         this.xpNavigatePanel(action);
       }
       return;
      }
      if(b.hasAttribute('data-xp-toggle')){
       const action=b.dataset.xpToggle;
       if(['doors','windows','port','trunk'].includes(action))this.xpToggle(action);
       return;
     }
     if(b.hasAttribute('data-xp-port')){
       const suffix=b.dataset.xpPort==='open'?'open_charge_port':b.dataset.xpPort==='close'?'close_charge_port':null;
       if(suffix)this.xpSend('button','press',suffix);
       return;
     }
     if(b.hasAttribute('data-xp-command')){
       if(b.dataset.xpCommand==='stop_charge')this.xpSend('button','press','stop_charge');
       return;
     }
     if(b.hasAttribute('data-xp-vehicle')){
       const actions={
         'lock.lock.door_lock':['lock','lock','door_lock'],
         'button.press.close_windows':['button','press','close_windows'],
         'button.press.close_trunk':['button','press','close_trunk'],
         'button.press.flash_lights':['button','press','flash_lights'],
         'button.press.honk_horn':['button','press','honk_horn'],
         'switch.turn_on.sentinel_switch':['switch','turn_on','sentinel_switch']
       };
       const command=actions[b.dataset.xpVehicle];
       if(command)this.xpSend(...command);
       return;
     }
     if(b.hasAttribute('data-xp-access')){
        const act=b.dataset.xpAccess;
        const enabled=this.vehicle()?.enable_access_controls??this._config.enable_access_controls??false;
        const allowed=enabled===true||enabled==='true';
        if(!allowed)return;
        if(act==='unlock')this.xpSend('lock','unlock','door_lock');
        if(act==='open_windows')this.xpSend('button','press','open_windows');
        return;
      }
      if(b.hasAttribute('data-xp-door-lock')){this.xpSend('lock','lock','door_lock');return;}
      if(b.hasAttribute('data-xp-window-close')){this.xpSend('button','press','close_windows');return;}
      if(b.hasAttribute('data-xp-map-details')){this.xpDetails('location','device_tracker');return;}
      if(b.hasAttribute('data-xp-map-action')){
        const action=b.dataset.xpMapAction;
        if(['honk_horn','flash_lights'].includes(action))this.xpMapDirectAction(action);
        return;
      }
      if(b.hasAttribute('data-xp-temp')){this.xpDoTemperature(Number(b.dataset.xpTemp));return;}
     if(b.hasAttribute('data-xp-climate')){
       this.xpSend('climate',b.dataset.xpClimate==='on'?'turn_on':'turn_off','cabin_climate');return;
     }
     if(b.hasAttribute('data-xp-switch')){
       if(b.dataset.xpSwitch==='defrost_switch')this.xpSend('switch','toggle','defrost_switch');
       return;
     }
     if(b.hasAttribute('data-xp-climate-switch')){
       // Only the seven Xpengtk comfort-mode switches may issue a command.
       // Require the integration's explicit capability AND policy approval.
       const suffix=b.dataset.xpClimateSwitch;
       const permitted=new Set(['climate_max_cooling','climate_max_heating',
         'climate_rear_defrost','climate_refresh','climate_sterilisation',
         'climate_ac_cleaning','climate_pet_mode']);
       if(!permitted.has(suffix))return;
       const ent=this.xpLive('switch',suffix);
       if(!ent||ent.state.attributes?.control_allowed!==true)return;
       if(!['on','off'].includes(ent.state.state))return;
       this.xpSend('switch',ent.state.state==='on'?'turn_off':'turn_on',suffix);
       return;
     }
     if(b.hasAttribute('data-xp-hvac-mode')){
       const mode=b.dataset.xpHvacMode,c=this.xpLive('climate','cabin_climate');
       if(c&&Array.isArray(c.state.attributes?.hvac_modes)&&c.state.attributes.hvac_modes.includes(mode))
         this.xpSend('climate','set_hvac_mode','cabin_climate',mode);
       return;
     }
     if(b.hasAttribute('data-xp-swing-mode')){
       const mode=b.dataset.xpSwingMode,c=this.xpLive('climate','cabin_climate');
       if(c&&Array.isArray(c.state.attributes?.swing_modes)&&c.state.attributes.swing_modes.includes(mode))
         this.xpSend('climate','set_swing_mode','cabin_climate',mode);
       return;
     }
     if(b.hasAttribute('data-xp-select')){
       const suffix=b.dataset.xpSelect,option=b.dataset.xpOption;
       const permitted=new Set(['driver_seat_heat_select','passenger_seat_heat_select',
         'driver_seat_ventilation_select','passenger_seat_ventilation_select',
         'left_rear_seat_heat_select','right_rear_seat_heat_select',
         'left_rear_seat_ventilation_select','right_rear_seat_ventilation_select',
         'steering_wheel_heat_select']);
       const ent=permitted.has(suffix)?this.xpLive('select',suffix):null;
       if(ent?.state?.attributes?.options?.includes(option) && !(suffix==='passenger_seat_heat_select'&&option==='Off')){
         this.xpSend('select','select_option',suffix,option);
       }
       return;
     }

     if(b.hasAttribute('data-xp-more')){
       this.xpNavigatePanel('extras');return;
     }
     if(b.hasAttribute('data-xp-extra-page')){
       const page=b.dataset.xpExtraPage;
       if(page==='maintenance'){this.xpNavigatePanel('maintenance');return;}
       if(['security','energy','schedule','power','updates','diagnostics'].includes(page)){
         this.xpNavigatePanel('extras',page);
       }
       return;
     }
     if(b.hasAttribute('data-xp-extra-back')){
       this.xpBackPanel();return;
     }
     if(b.hasAttribute('data-xp-hvac-schedule')){
       const id=b.dataset.xpHvacSchedule;
       const schedule=this.xpLive('sensor','hvac_schedules');
       const matches=Array.isArray(schedule?.state.attributes?.schedules)?
         schedule.state.attributes.schedules.some(item=>item&&item.appointment_id!=null&&String(item.appointment_id)===id):false;
       if(!matches)return;
       const suffix='hvac_schedule_'+id,entity=this.xpLive('switch',suffix);
       if(!entity||!['on','off'].includes(entity.state.state))return;
       this.xpSend('switch',entity.state.state==='on'?'turn_off':'turn_on',suffix);
       return;
     }
     if(b.hasAttribute('data-xp-extra-detail')){
       const lookup={
         schedules:['sensor','hvac_schedules'], calendar:['calendar','hvac_schedule_calendar'],
         maintenance:['sensor','maintenance'], ota:['sensor','ota_upgrade']
       };
       const key=lookup[b.dataset.xpExtraDetail];
       if(key)this.xpDetails(key[1],key[0]);
       return;
     }
     if(b.hasAttribute('data-xp-extra-action')){
       const cmds={
         'guard_on':['switch','turn_on','sentinel_switch'],
         'guard_off':['switch','turn_off','sentinel_switch'],
         'v2l_on':['switch','turn_on','trunk_power_switch'],
         'v2l_off':['switch','turn_off','trunk_power_switch'],
         'ota_on':['switch','turn_on','auto_upgrade_switch'],
         'ota_off':['switch','turn_off','auto_upgrade_switch']
       };
       const action=b.dataset.xpExtraAction;
       if(action==='guard_off'&&!this.xpAccessAllowed())return;
       const command=cmds[action];
       if(command&&this.xpLive(command[0],command[2]))this.xpSend(...command);
       return;
     }
     if(b.hasAttribute('data-meta-toggle')){this._infoOpen=!this._infoOpen;this.render();return;}
     if(b.hasAttribute('data-tire-toggle')){this._tireOpen=!this._tireOpen;this._infoOpen=false;this.render();return;}
    if(b.hasAttribute('data-cycle')){this._vehicleIndex=(this._vehicleIndex+1)%this.vehicles().length;this._tireOpen=false;this._xpPanel=null;this._xpExtraSection=null;this._xpNavStack=[];this._xpengRegistryLoaded=false;this._xpengByKey=null;this._xpMapElement=null;this._xpMapEntityId=null;this.ensureXpengRegistry();this.render();}
  });
   this.shadowRoot.addEventListener('input',ev=>{
     const slider=ev.target.closest('input[data-xp-range]');
     if(!slider)return;
     const label=slider.closest('label'),output=label?.querySelector('span b');
     if(output)output.textContent=slider.value+(slider.dataset.xpRange==='charge_limit_control'?'%':'');
   });
   this.shadowRoot.addEventListener('change',ev=>{
     const slider=ev.target.closest('input[data-xp-range]');
     if(!slider)return;
     const key=slider.dataset.xpRange;
     if(!['charge_limit_control','fan_speed_control','sentinel_sensitivity_control','trunk_power_timer_control'].includes(key))return;
     const entity=this.xpLive('number',key);
     if(!entity)return;
     const attrs=entity.state.attributes||{};
     const lo=Number(attrs.min??(key==='charge_limit_control'?50:1));
     const hi=Number(attrs.max??(key==='charge_limit_control'?100:8));
     const step=Number(attrs.step??(key==='charge_limit_control'?5:1));
     const raw=Number(slider.value);
     if(!Number.isFinite(raw)||!Number.isFinite(lo)||!Number.isFinite(hi)||!Number.isFinite(step)||step<=0)return;
     const value=Math.max(lo,Math.min(hi,Math.round((raw-lo)/step)*step+lo));
     this.xpSend('number','set_value',key,value);
   });
 }

 async ensureXpengRegistry(){
  if(this._xpengRegistryPending||this._xpengRegistryLoaded
    ||(this._xpengRegistryRetryAfter&&Date.now()<this._xpengRegistryRetryAfter))return;
  const conn=this._hass?.connection;
  if(typeof conn?.sendMessagePromise!=='function')return;
  this._xpengRegistryPending=true;
  try{
   const entries=await conn.sendMessagePromise({type:'config/entity_registry/list'});
   const selection=xpVehicleRegistryRows(entries,this.prefix(),this.vehicle()?.xpeng_device_id??this._config.xpeng_device_id);
   this._xpengByKey=selection.byKey;
   this._xpengEntities=selection.entries;
   this._xpengRegistryMessage=selection.message;
   this._xpengObservedStateIds=new Set(Object.keys(this._hass?.states||{}));
   this._xpengRegistryRetryAfter=0;
   this._xpengRegistryLoaded=true;
   this.render();
  }catch(error){
   this._xpengRegistryMessage='registry_unavailable';
   this._xpengRegistryRetryAfter=Date.now()+30000;
  }finally{
   this._xpengRegistryPending=false;
  }
 }
 /* Discover a single vehicle's standard Xpengtk VIN-based entity prefix.
  * Never guess when more than one vehicle is present. Renames use Entity Registry.
  */
 xpAutoVehiclePrefix(){
  const ids=Object.keys(this._hass?.states||{});
  const find=pattern=>[...new Set(ids.map(id=>pattern.exec(id)?.[1]).filter(Boolean))];
  const trackers=find(/^device_tracker\.(xpeng_[a-z0-9]{6})_location$/);
  if(trackers.length>1)return null;
  if(trackers.length===1)return trackers[0];
  const batteries=find(/^sensor\.(xpeng_[a-z0-9]{6})_battery$/);
  return batteries.length===1?batteries[0]:null;
 }
 xpPrefixes(){return [...new Set([this.prefix(),this.xpAutoVehiclePrefix()].filter(Boolean))];}
 xpengEntity(domain,suffix){
  const key=domain+'.'+suffix;
  const extra={
   'binary_sensor.windows':['any_window_open'],
   'binary_sensor.locked':['lock'],
   'sensor.slow_charge_port':['charge_port'],
   'sensor.maintenance':['next_maintenance']
  }[key]||[];
  const tails=[XP_CONTROL_FALLBACKS[key],suffix,...extra].filter(Boolean);
  const aliases=XP_CONTROL_FALLBACKS[key];
  const aliasSuffixes=(Array.isArray(aliases)?aliases:[aliases]).filter(Boolean);
  // Resolve the canonical Xpengtk key first, then known previous/alternate
  // keys. This also survives an upstream entity-key rename after the entity_id
  // itself has been customized in Home Assistant.
  const registryKeys=[key,...aliasSuffixes.map(x=>domain+'.'+x),...extra.map(x=>domain+'.'+x)];
  const candidates=[...new Set([
   ...registryKeys.map(k=>this._xpengByKey?.[k]),
   ...this.xpPrefixes().flatMap(prefix=>tails.map(t=>domain+'.'+prefix+'_'+t))
  ].filter(Boolean))];
  const states=this._hass?.states||{};
  return candidates.find(id=>states[id]&&!XP_INVALID.has(String(states[id].state).trim().toLowerCase()))
    ||candidates.find(id=>states[id])||null;
 }

 xpUiEnabled(){const v=this.vehicle()?.show_controls??this._config.show_controls;return v===undefined?this.model()==='G6':v===true||v==='true';}
 xpLive(domain,suffix){
  const id=this.xpengEntity(domain,suffix);
  const state=id?this._hass?.states?.[id]:null;
  // Xpengtk reports the cabin climate entity as 'unknown' while the vehicle has not
  // published an HVAC mode, but its temperature range and controls remain usable.
  return state&&state.state!=='unavailable'&&(domain==='button'||domain==='climate'||state.state!=='unknown')?{id,state}:null;
 }
 xpClimateRunning(climate){
  const mode=climate?.state?.state;
  if(mode==='off')return false;
  if(mode&&mode!=='unknown')return true;
  const status=this.xpLive('binary_sensor','hvac_on');
  return status&&['on','off'].includes(status.state.state)?status.state.state==='on':null;
 }
 xpClimatePanelAvailable(){
  // Open Climate whenever any cabin-climate entity is reachable; each control
  // inside the panel already hides or disables itself when its entity is missing.
  if(this.xpLive('climate','cabin_climate'))return true;
  return ['hvac_on','climate_auto'].some(k=>this.xpLive('binary_sensor',k))||
   ['climate_max_cooling','climate_max_heating','climate_rear_defrost','climate_refresh','climate_sterilisation','climate_ac_cleaning','climate_silent_mode','climate_pet_mode','defrost_switch'].some(k=>this.xpLive('switch',k))||
   !!this.xpLive('number','fan_speed_control')||this.number('fan_speed')!==null;
 }
 xpChargingActive(){
  // A confirmed unplugged cable overrides stale charging telemetry.
  if(this.bool('plugged')===false)return false;
  if(xpChargingActive(this.val('charging'))!==true)return false;
  // Charging means energy is actually flowing: a reported power of 0 kW
  // (plugged in, idle, complete or waiting) is not a charging session.
  const power=this.number('power');
  return power===null||power>0;
 }
 xpActionState(action){
   if(action==='doors'){
     const state=this.xpLive('lock','door_lock')?.state?.state;
     if(state==='locked'||state==='unlocked')return state==='locked'?'closed':'open';
     // In Xpengtk binary_sensor.locked: ON means *unlocked*, OFF means locked.
     const sensor=this.xpLive('binary_sensor','locked')?.state?.state;
     return sensor==='on'?'open':sensor==='off'?'closed':null;
   }
   if(action==='trunk'){
     const cover=this.xpLive('cover','trunk')?.state;
     const coverState=String(cover?.state??'').toLowerCase();
     if(coverState==='open')return 'open';
     if(coverState==='closed')return 'closed';
     if(typeof cover?.attributes?.is_closed==='boolean')return cover.attributes.is_closed?'closed':'open';
     const state=this.xpLive('binary_sensor','trunk')?.state?.state;
     return state==='off'?'closed':state==='on'?'open':null;
   }
   if(action==='windows'){
     const cover=this.xpLive('cover','windows')?.state;
     const coverState=String(cover?.state??'').toLowerCase();
     if(coverState==='open')return 'open';
     if(coverState==='closed')return 'closed';
     if(typeof cover?.attributes?.is_closed==='boolean')return cover.attributes.is_closed?'closed':'open';
     const state=this.xpLive('binary_sensor','windows')?.state?.state;
     return state==='off'?'closed':state==='on'?'open':null;
   }
   if(action==='port'){
     const cover=this.xpLive('cover','charge_port')?.state;
     const coverState=String(cover?.state??'').toLowerCase();
     if(coverState==='open')return 'open';
     if(coverState==='closed')return 'closed';
     if(typeof cover?.attributes?.is_closed==='boolean')return cover.attributes.is_closed?'closed':'open';
     // Xpengtk slow-charge-port enum: Closed / Open / Connected (with optional raw 0/1/2).
     const raw=this.xpLive('sensor','slow_charge_port')||this.xpLive('sensor','charge_port');
     const val=String(raw?.state?.state??'').trim().toLowerCase();
     return ['closed','0'].includes(val)?'closed':['open','1'].includes(val)?'open':null;
   }
   return null;
 }
 xpCoverAction(action,direction,buttonSuffix,label){
   const coverSuffix={windows:'windows',trunk:'trunk',port:'charge_port'}[action];
   const cover=coverSuffix?this.xpLive('cover',coverSuffix):null;
   const features=Number(cover?.state?.attributes?.supported_features);
   const feature=direction==='open'?1:2; // Home Assistant CoverEntityFeature.OPEN / CLOSE
   if(cover&&Number.isFinite(features)&&(features&feature)){
     return {domain:'cover',service:direction+'_cover',suffix:coverSuffix,label};
   }
   const button=this.xpLive('button',buttonSuffix);
   return button?{domain:'button',service:'press',suffix:buttonSuffix,label}:null;
 }
 xpToggleTarget(action){
   const state=this.xpActionState(action);
   if(state===null)return null;
   if(action==='doors')return state==='open'
     ?{domain:'lock',service:'lock',suffix:'door_lock',label:'Lock vehicle'}
     :this.xpAccessAllowed()?{domain:'lock',service:'unlock',suffix:'door_lock',label:'Unlock vehicle'}:null;
   if(action==='windows'){
     if(state==='open')return this.xpCoverAction('windows','close','close_windows','Close windows');
     return this.xpAccessAllowed()?this.xpCoverAction('windows','open','open_windows','Open windows'):null;
   }
   if(action==='trunk'){
     if(state==='open')return this.xpCoverAction('trunk','close','close_trunk','Close Trunk');
     return this.xpAccessAllowed()?this.xpCoverAction('trunk','open','open_trunk','Open Trunk'):null;
   }
   if(action==='port')return state==='open'
     ?this.xpCoverAction('port','close','close_charge_port','Close charging port')
     :this.xpCoverAction('port','open','open_charge_port','Open charging port');
   return null;
 }
 xpPendingToggle(action){
   const pending=this._xpTogglePending?.[action];
   if(!pending)return null;
   const elapsed=Date.now()-pending.at;
   if(elapsed>=12000||(elapsed>=1800&&this.xpActionState(action)===pending.expected)){
     delete this._xpTogglePending[action];
     return null;
   }
   return pending;
 }
 xpToggle(action){
   // Lock out double taps and stale alternating entity reports while an actual
   // vehicle command is being processed. Sensor updates never send commands.
   if(this.xpPendingToggle(action))return;
   const target=this.xpToggleTarget(action);
   if(!target||!this.xpLive(target.domain,target.suffix))return;
   this._xpTogglePending??=Object.create(null);
   const marker={target,expected:this.xpActionState(action)==='open'?'closed':'open',at:Date.now()};
   this._xpTogglePending[action]=marker;
   this.render();
   const sent=this.xpSend(target.domain,target.service,target.suffix,undefined,true);
   Promise.resolve(sent).then(ok=>{
     if(ok===false&&this._xpTogglePending[action]===marker){
       delete this._xpTogglePending[action];
       this.render();
     }
   });
   if(typeof setTimeout==='function')setTimeout(()=>{
     if(this._xpTogglePending?.[action]===marker){
       delete this._xpTogglePending[action];this.render();
     }
   },12000);
 }
 xpToggleButton(action){
   const pending=this.xpPendingToggle(action);
   const target=pending?.target||this.xpToggleTarget(action);
   const usable=!pending&&target&&this.xpLive(target.domain,target.suffix);
   const title=target?.label||(this.xpActionState(action)===null?'Status unknown':'Access permission required');
   return '<button type="button" data-xp-toggle="'+action+'" '+(usable?'':'disabled')+
     ' aria-label="'+xpEsc(title)+'" title="'+xpEsc(title)+'">'+
     xpIcon(action==='doors'?(target?.service==='unlock'?'unlock':'lock'):action==='trunk'?(target?.service==='open_cover'||target?.suffix==='open_trunk'?'trunk_open':target?.service==='close_cover'||target?.suffix==='close_trunk'?'trunk_close':'trunk'):action==='port'?(target?.service==='open_cover'||target?.suffix==='open_charge_port'?'port_open':'plug'):(target?.service==='open_cover'||target?.suffix==='open_windows'?'windows_open':'windows'),20)+'<span>'+xpEsc(title)+'</span></button>';
 }
 xpDock(){
   if(!this.xpUiEnabled())return '';
   const items=[
     ['climate','fan','Climate'],
     ['doors','lock','Lock'],['windows','windows','Windows'],
     ['port','plug','Charging port'],['trunk','trunk','Tailgate'],
     ['maintenance','maintenance','Maintenance'],['map','pin','Location']
   ];
   return '<nav class="xp-ux-dock xp-ux-dock-seven" aria-label="Vehicle controls and shortcuts" dir="rtl">'+
     items.map(([action,icon,title])=>{
       const toggle=['doors','windows','port','trunk'].includes(action);
       const pending=toggle?this.xpPendingToggle(action):null;
       const target=toggle?(pending?.target||this.xpToggleTarget(action)):null;
       const available=toggle?!pending&&!!(target&&this.xpLive(target.domain,target.suffix)):
         action==='climate'?this.xpClimatePanelAvailable():true;
       const label=toggle?(target?.label||(this.xpActionState(action)===null?'Status unknown':'Access permission required')):title;
       const compact=toggle?({
         'Lock vehicle':'Lock','Unlock vehicle':'Unlock',
         'Close windows':'Close windows','Open windows':'Open windows',
         'Close charging port':'Close port','Open charging port':'Open port',
         'Close Trunk':'Close Trunk','Open Trunk':'Open Trunk'
       }[label]||'Unavailable'):title;
       const ico=action==='doors'?(target?.service==='unlock'?'unlock':'lock'):
         action==='windows'?(target?.suffix==='open_windows'?'windows_open':'windows'):
         action==='port'?(target?.suffix==='open_charge_port'?'port_open':'plug'):
         action==='trunk'?(target?.suffix==='open_trunk'?'trunk_open':target?.suffix==='close_trunk'?'trunk_close':'trunk'):icon;
       return '<button class="xp-ux-dock-action" type="button" '+
         (toggle?'data-xp-toggle="'+action+'"':'data-xp-open="'+action+'"')+
         ' aria-label="'+xpEsc(label)+'" '+(pending?'aria-busy="true" ':'')+(available?'':'disabled')+'>'+
         xpIcon(ico,27)+'<small>'+xpEsc(compact)+'</small></button>';
     }).join('')+'</nav>';
 }
 xpSeatShownState(suffix){
   const e=this.xpLive('select',suffix);if(!e)return null;
   const old=e.state.state,pending=this._xpSeatPending?.[suffix];
   if(!pending)return old;
   if((pending.sent===true&&old===pending.option)||Date.now()-pending.at>90000){
     delete this._xpSeatPending[suffix];return old;
   }
   return pending.option;
 }
 xpSeatButtons(){
   const zones=[
     ['wheel','Steering wheel',['steering_wheel_heat_select']],
     ['driver','Driver',['driver_seat_heat_select','driver_seat_ventilation_select']],
     ['passenger','Passenger',['passenger_seat_heat_select','passenger_seat_ventilation_select']],
     ['rear_left','Rear left',['left_rear_seat_heat_select','left_rear_seat_ventilation_select']],
     ['rear_right','Rear right',['right_rear_seat_heat_select','right_rear_seat_ventilation_select']]
   ];
   return zones.map(([zone,label,keys])=>{
     const buttons=keys.map(key=>{
       const e=this.xpLive('select',key);
       if(!e)return '';
       const state=this.xpSeatShownState(key);
       const active=state&&state!=='Off';
       const vent=key.includes('ventilation');
       const type=vent?'xp-ux-cycle-vent':'xp-ux-cycle-heat';
       const title=(vent?'Ventilation ':'Heating ')+label;
       const busy=this._xpSeatBusy?.[key];
       const icon=zone==='wheel'?'wheel_heat':vent?'seat_vent':'seat_heat';
       return '<button type="button" class="xp-ux-cycle '+type
         +(active?' xp-ux-cycle-on':'')+(busy?' xp-ux-cycle-busy':'')
         +'" data-xp-cycle="'+xpEsc(key)+'" aria-label="'+xpEsc(title+', Level '+xpSeatLevel(state))
         +'" title="'+xpEsc(title)+'" aria-pressed="'+String(!!active)+'">'
         +xpIcon(icon,20)+'<span class="xp-ux-level">'+xpSeatLevel(state)+'</span>'
         +'<small class="xp-cabin-action-label">'+(zone==='wheel'?'Steering wheel':vent?'Ventilation':'Heating')+'</small>'
         +'</button>';
     }).filter(Boolean).join('');
     return buttons?'<div class="xp-ux-hotspot-zone xp-ux-'+zone+'" data-xp-zone="'+zone
       +'" role="group" aria-label="'+label+'">'+buttons+'</div>':'';
   }).join('');
 }
 async xpCycleSeat(suffix){
   const allowed=new Set([
     'driver_seat_heat_select','passenger_seat_heat_select',
     'driver_seat_ventilation_select','passenger_seat_ventilation_select',
     'left_rear_seat_heat_select','right_rear_seat_heat_select',
     'left_rear_seat_ventilation_select','right_rear_seat_ventilation_select',
     'steering_wheel_heat_select'
   ]);
   if(!allowed.has(suffix))return;
   const e=this.xpLive('select',suffix);
   const choices=e?.state.attributes?.options;
   if(!e||!Array.isArray(choices))return;
   const next=xpNextSeatOption(this.xpSeatShownState(suffix),choices,suffix);
   if(!next){this._xpNotice='Heating or ventilation level unavailable.';this.render();return;}
   if(suffix==='passenger_seat_heat_select'&&next==='Off'){
     this._xpNotice='Turning off front passenger seat heating is not supported by Xpengtk. Use the vehicle controls.';
     this.render();return;
   }
   this._xpSeatPending??=Object.create(null);
   this._xpSeatPending[suffix]={option:next,at:Date.now()};
   this._xpNotice='';
   this.render();
   if(this._xpSeatBusy?.[suffix])return;
   this._xpSeatBusy??=Object.create(null);
   this._xpSeatBusy[suffix]=true;
   let lastSent=null;
   try{
     while(this._xpSeatPending?.[suffix]){
       const target=this._xpSeatPending[suffix].option;
       if(target===lastSent)break;
       const ent=this.xpLive('select',suffix);
       if(!ent?.state.attributes?.options?.includes(target))throw Error('This level is currently unsupported.');
       if(typeof this._hass?.callService!=='function')throw Error('Home Assistant service unavailable.');
       await this._hass.callService('select','select_option',{entity_id:ent.id,option:target});
       if(this._xpSeatPending?.[suffix]?.option===target)this._xpSeatPending[suffix].sent=true;
       lastSent=target;
     }
   }catch(error){
     delete this._xpSeatPending[suffix];
     this._xpNotice='Seat command failed: '+(error?.message||'Error');
   }finally{
     delete this._xpSeatBusy[suffix];
     this.render();
   }
 }
 xpCabinHotspots(){
   return this.xpSeatButtons();
 }
 // Xpengtk currently does not publish an interior-colour sensor.
 // Only a colour from the selected vehicle's actual entity registry may
 // supersede the editor setting, otherwise the editor stays authoritative.
 xpCabinFinish(){
   const selected=this.appearance().interior;
   if(this.model()!=='G6')return selected;
   if(this.paint()==='black_edition')return 'dark_gray'; // Black Edition mandates a black/dark cabin.
   const entityId=this._xpengByKey?.['sensor.interior_color']||this._xpengByKey?.['sensor.cabin_color'];
   const entry=entityId?this._hass?.states?.[entityId]:null;
   const raw=String(entry?.state??'').trim().toLowerCase().replace(/[ -]+/g,'_');
   if(['white','light','light_gray','light_grey'].includes(raw))return 'light_gray';
   if(['black','dark','dark_gray','dark_grey'].includes(raw))return 'dark_gray';
   return selected;
 }
 xpCabinView(){
   const a={...this.appearance(),interior:this.xpCabinFinish()};
   const finish=XP_INTERIORS.find(x=>x.id===a.interior)||XP_INTERIORS[0];
   const multi=Array.isArray(this._config.vehicles)&&this._config.vehicles.length>0;
   const photos=multi?this.vehicle()?.interior_images:this._config.interior_images;
   const custom=photos&&typeof photos==='object'?photos[a.interior]:null;
   // Both owner photos are shared by every G6 year/trim and never replaced by SVG.
   const known=a.model==='G6';
   const photo=known?this.artworkUrl('vehicles/g6/interior_'+a.interior+'.webp'):null;
   const candidates=[
     ...(xpLocalArtworkPath(custom)?[{src:custom,portrait:!(this._config.interior_images_landscape===true)}]:[]),
     ...(photo?[{src:photo,portrait:true}]:[])
   ];
   const found=candidates.find(x=>!this._failedArtwork.has(x.src));
   if(!found&&known)return '<div class="xp-ux-cabin xp-ux-cabin-art xp-ux-cabin-missing" role="status" dir="rtl">The selected G6 interior photo is unavailable. No substitute illustration is displayed.</div>';
   if(!found)return this.xpCabinFallback();
   const orientation=found.portrait?' xp-ux-cabin-portrait':'';
   return '<div class="xp-ux-cabin xp-ux-cabin-art'+orientation+'" dir="ltr"><img class="xp-ux-cabin-picture" data-cabin-art src="'+xpEsc(found.src)
     +'" alt="'+xpEsc(a.model+' '+a.year+', '+finish.label+' interior')+'" loading="eager">'
     +this.xpCabinHotspots()+'</div>';
 }
 xpCabinFallback(){
  const a=this.appearance();
  const finish=XP_INTERIORS.find(x=>x.id===a.interior)||XP_INTERIORS[0];
  const pictures=Array.isArray(this._config.vehicles)&&this._config.vehicles.length?this.vehicle()?.interior_images:this._config.interior_images;
  const selected=pictures&&typeof pictures==='object'?pictures[a.interior]:null;
  if(xpLocalArtworkPath(selected))return '<div class="xp-ux-cabin"><img src="'+xpEsc(selected)+'" loading="lazy" alt="'+xpEsc('Vehicle interior '+a.model+' in '+finish.label)+'" class="xp-ux-cabin-picture">'
    +'</div>';
  const seat=xpEsc(finish.hex),shade=xpEsc(finish.secondary);
  // Honest, colour-matched illustration, never an invented factory photograph.
  const seatShape=(x,y,w,h)=>'<g><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="24" fill="'+shade+'" stroke="#87a4b9" stroke-opacity=".48" stroke-width="2"/>'
   +'<rect x="'+(x+9)+'" y="'+(y+9)+'" width="'+(w-18)+'" height="'+(h-18)+'" rx="18" fill="'+seat+'" stroke="#a8b9bf" stroke-opacity=".35"/>'
   +'<path d="M'+(x+15)+' '+(y+h*.48)+'h'+(w-30)+'" stroke="'+shade+'" stroke-width="6" opacity=".48"/></g>';
  const seatHtml=seatShape(105,112,130,151)+seatShape(447,112,130,151)
    +seatShape(105,278,130,87)+seatShape(276,278,130,87)+seatShape(447,278,130,87);
  return '<div class="xp-ux-cabin xp-ux-cabin-art xp-ux-cabin-fallback" dir="ltr"><svg viewBox="0 0 680 390" role="img" aria-label="'+xpEsc('Vehicle cabin illustration '+a.model+' — '+finish.label)+'">'
    +'<rect x="43" y="7" width="594" height="375" rx="87" fill="#0c1e30" stroke="#6c859c" stroke-width="4"/>'
    +'<path d="M91 55Q340 5 589 55L605 104H75Z" fill="#1b324a" stroke="#5c819c" stroke-width="3"/>'
    +'<rect x="294" y="78" width="92" height="39" rx="8" fill="#101620" stroke="#407197" stroke-width="2"/>'
    +'<circle cx="170" cy="87" r="31" fill="none" stroke="'+seat+'" stroke-width="10"/>'
    +'<path d="M151 77h38m-19 0v30" stroke="'+shade+'" stroke-width="4"/>'
    +'<rect x="288" y="122" width="104" height="153" rx="18" fill="#1c2c39" stroke="#5a778d"/>'
    +seatHtml+'</svg>'
    +this.xpSeatButtons()
    +'</div>';
 }
 xpTempControl(){
  const c=this.xpLive('climate','cabin_climate');
  if(!c)return '<p>Climate controls are unavailable.</p>';
  const attrs=c.state.attributes||{};
  const target=attrs.temperature===null||attrs.temperature===undefined||attrs.temperature===''?null:Number(attrs.temperature);
  const inside=attrs.current_temperature===null||attrs.current_temperature===undefined||attrs.current_temperature===''?null:Number(attrs.current_temperature);
  const insideText=inside!==null&&Number.isFinite(inside)?xpNum(inside,1)+'°C':this.num('cabin','°C',1);
  const known=target!==null&&Number.isFinite(target)&&target>=Number(attrs.min_temp??16)&&target<=Number(attrs.max_temp??32);
  const value=known?xpNum(target,1)+'°C':'—';
  return '<section class="xp-ux-climate-card xp-climate-temp-panel" aria-label="Cabin temperature">'
   +'<div class="xp-ux-climate-caption"><strong>Temperature</strong></div>'
   +'<div class="xp-climate-thermometers"><div class="xp-climate-inside"><small>Current temperature</small><b>'+xpEsc(insideText)+'</b></div>'
   +'<div class="xp-climate-target"><small>Target temperature</small>'
   +'<div class="xp-ux-temp-line"><button type="button" data-xp-temp="-1" aria-label="Decrease by half a degree" '+(known?'':'disabled')+'>−</button>'
   +'<b>'+value+'</b><button type="button" data-xp-temp="1" aria-label="Increase by half a degree" '+(known?'':'disabled')+'>+</button></div></div></div>'
   +'</section>';
 }
 xpFanControl(){
  const c=this.xpLive('number','fan_speed_control');
  if(!c){
    const reading=this.number('fan_speed');
    if(reading===null)return '';
    return '<div class="xp-ux-range-row xp-climate-fan-panel xp-fan-readonly" role="status">'
      +'<span>'+xpIcon('fan',24)+' <span>Fan level</span> <b dir="ltr">'
      +xpEsc(xpNum(reading))+'</b></span></div>';
  }
  const a=c.state.attributes||{},min=Number(a.min??1),max=Number(a.max??8),step=Number(a.step??1);
  const v=Number(c.state.state);
  if(!Number.isFinite(v)||!Number.isFinite(min)||!Number.isFinite(max)||step<=0)return '';
  // One segment per REAL HA fan step; never present a fictional 10-level
  // control when Xpengtk actually advertises 8.
  const count=Math.min(12,Math.max(1,Math.round((max-min)/step)+1));
  const bars=Array.from({length:count},(_,i)=>{
    const threshold=min+i*step;
    return '<i class="'+(v+0.001>=threshold?'xp-fan-bar-on':'')+'" aria-hidden="true"></i>';
  }).join('');
  return '<label class="xp-ux-range-row xp-climate-fan-panel">'
    +'<span>'+xpIcon('fan',24)+' <span>Fan level</span> <b dir="ltr">'+xpEsc(xpNum(v))+' / '+xpEsc(xpNum(max))+'</b></span>'
    +'<div class="xp-fan-bars" aria-hidden="true">'+bars+'</div>'
    +'<input type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+v+'" data-xp-range="fan_speed_control" aria-label="Fan speed"></label>';
 }
 xpClimatePrimaryControls(){
  const climate=this.xpLive('climate','cabin_climate');
  if(!climate)return '';
  const known=this.xpClimateRunning(climate),running=known===true;
  const a=climate.state.attributes||{}, modes=Array.isArray(a.hvac_modes)?a.hvac_modes:[];
  let auto='';
  if(modes.includes('auto')){
    const active=climate.state.state==='auto';
    auto='<button type="button" class="xp-climate-primary'+(active?' xp-ux-selected':'')
      +'" data-xp-hvac-mode="auto" aria-pressed="'+String(active)+'">'+xpIcon('auto',27)
      +'<b>AUTO</b><small>'+(active?'On':'Automatic mode')+'</small></button>';
  }else{
    const status=this.xpLive('binary_sensor','climate_auto');
    if(status&&['on','off'].includes(status.state.state)){
      const active=status.state.state==='on';
      auto='<span class="xp-climate-primary xp-ux-climate-readonly'+(active?' xp-ux-selected':'')
        +'" role="status" aria-label="AUTO mode: '+(active?'On':'Off')+'">'+xpIcon('auto',27)
        +'<b>AUTO</b><small>'+(active?'On • Status only':'Off • Status only')+'</small></span>';
    }
  }
  return '<div class="xp-climate-primary-controls" role="group" aria-label="Climate and automatic mode controls">'
   +'<button type="button" class="xp-climate-primary xp-climate-power'+(running?' xp-ux-selected':'')
   +'" data-xp-climate="'+(running?'off':'on')+'" aria-pressed="'+String(running)+'">'
   +xpIcon('power',32)+'<b>Climate power</b><small>'+(known===null?'Status unknown':running?'On':'Off')+'</small></button>'
   +auto+'</div>';
 }

 xpClimateFeatures(){
  // Secondary climate functions only. Main ON/OFF and AUTO are above temperature.
  const climate=this.xpLive('climate','cabin_climate');
  const defrost=this.xpLive('switch','defrost_switch');
  const schedule=this.xpLive('calendar','hvac_schedule_calendar')||
    this.xpLive('sensor','hvac_schedules');
  const tiles=[];
  if(climate){
    const a=climate.state.attributes||{};
    if(Array.isArray(a.swing_modes)&&a.swing_modes.length>1){
      const current=String(a.swing_mode||a.swing_modes[0]),n=a.swing_modes.indexOf(current);
      const next=a.swing_modes[(n+1)%a.swing_modes.length];
      tiles.push('<button type="button" class="xp-ux-climate-feature" data-xp-swing-mode="'+xpEsc(next)
        +'" title="'+xpEsc('Change airflow direction to '+next)+'">'+xpIcon('refresh',25)
        +'<span>Airflow direction</span><small>'+xpEsc(current)+'</small></button>');
    }
  }
   const mirror=this.xpLive('binary_sensor','mirror_heating');
   if(mirror&&['on','off'].includes(mirror.state.state)){
     tiles.push('<span class="xp-ux-climate-feature xp-ux-climate-readonly" role="status">'+
       xpIcon('windscreen',25)+'<span>Mirror heating</span><small>'+
       (mirror.state.state==='on'?'On • Status only':'Off • Status only')+'</small></span>');
   }
   if(defrost){
     const active=defrost.state.state==='on';
     tiles.push('<button type="button" class="xp-ux-climate-feature'
       +(active?' xp-ux-selected':'')+'" data-xp-switch="defrost_switch" aria-pressed="'
       +String(active)+'">'+xpIcon('windscreen',25)
       +'<span>Windshield defrost</span><small>'
       +(active?'On':'Off')+'</small></button>');
   }
   // Xpengtk 0.6.28+ exposes these seven as real SwitchEntity controls.
   // Each switch publishes control_allowed after checking vehicle capability
   // and the integration's command policy. Never guess support from On/Off.
   // Older Xpengtk builds and read-only policies stay safely status-only.
   const newModes=[
     ['climate_max_cooling','Max Cooling','snowflake'],
     ['climate_max_heating','Max Heating','thermometer'],
     ['climate_rear_defrost','Rear Defrost','windscreen'],
     ['climate_refresh','Air Refresh','refresh'],
     ['climate_sterilisation','Sterilisation','shield'],
     ['climate_ac_cleaning','A/C Cleaning','fan'],
     ['climate_pet_mode','Pet Mode','info']
   ];
   const modeTiles=[];
   for(const [suffix,label,icon] of newModes){
     const id=this.xpengEntity('switch',suffix);
     const state=id?this._hass?.states?.[id]:null;
     if(!state)continue;
     const value=state.state;
     const known=value==='on'||value==='off';
     const status=known?(value==='on'?'On':'Off'):'Unavailable';
     const allowed=known&&state.attributes?.control_allowed===true;
     if(allowed){
       modeTiles.push('<button type="button" class="xp-ux-climate-feature'
         +(value==='on'?' xp-ux-selected':'')+'" data-xp-climate-switch="'
         +xpEsc(suffix)+'" aria-pressed="'+String(value==='on')
         +'" aria-label="'+xpEsc(label+': '+status+'. Toggle')+'">'
         +xpIcon(icon,25)+'<span>'+xpEsc(label)+'</span><small>'
         +status+'</small></button>');
     }else{
       modeTiles.push('<span class="xp-ux-climate-feature xp-ux-climate-readonly'
         +(value==='on'?' xp-ux-selected':'')+'" role="status" aria-label="'
         +xpEsc(label+': '+status+'. Status only')+'">'+xpIcon(icon,25)
         +'<span>'+xpEsc(label)+'</span><small>'+status
         +' • Status only</small></span>');
     }
   }
   if(modeTiles.length)tiles.push(...modeTiles);
   if(schedule){
     tiles.push('<button type="button" class="xp-ux-climate-feature" data-xp-extra-page="schedule">'
       +xpIcon('clock',25)+'<span>Schedule climate</span><small>View existing schedules</small></button>');
   }
   return tiles.length?'<div class="xp-ux-climate-features" role="group" aria-label="Climate functions">'
     +tiles.join('')+'</div>':'';
 }

 xpSeatControls(){
  const slots=[
    ['driver','Driver','driver_seat_heat_select','driver_seat_ventilation_select'],
    ['passenger','Passenger','passenger_seat_heat_select','passenger_seat_ventilation_select'],
    ['rear_left','Rear left','left_rear_seat_heat_select','left_rear_seat_ventilation_select'],
    ['rear_right','Rear right','right_rear_seat_heat_select','right_rear_seat_ventilation_select'],
    ['wheel','Heated steering wheel','steering_wheel_heat_select',null]
  ];
  const focus=this._xpSeatFocus;
  const controls=slots.filter(r=>!focus||r[0]===focus).map(([zone,title,heat,cool])=>{
    const rows=[['Heating',heat],['Ventilation',cool]].filter(([,suffix])=>suffix&&this.xpLive('select',suffix));
    if(!rows.length)return '';
    return '<article class="xp-ux-seat"><h3>'+title+'</h3>'+rows.map(([label,suffix])=>{
      const ent=this.xpLive('select',suffix),current=ent.state.state;
      const choices=(Array.isArray(ent.state.attributes?.options)?ent.state.attributes.options:[]).filter(s=>typeof s==='string');
      // The passenger front heat Off command is not supported by the current integration.
      const options=choices.map(choice=>{
        const unsupported=title==='Passenger'&&suffix==='passenger_seat_heat_select'&&choice==='Off';
        const short=choice==='Off'?'Off':(/[1-3]/.exec(choice)?.[0]||choice);
        const active=choice===current?' xp-ux-selected':'';
        return '<button type="button" data-xp-select="'+xpEsc(suffix)+'" data-xp-option="'+xpEsc(choice)+'" class="'+active+'" '+(unsupported?'disabled title="Passenger heating off is not supported by the integration"':'')+' aria-pressed="'+(choice===current)+'">'+xpEsc(short)+'</button>';
      }).join('');
      return '<div class="xp-ux-seat-line"><span>'+label+'</span><div class="xp-ux-seat-options">'+options+'</div></div>';
    }).join('')+'</article>';
  }).filter(Boolean).join('');
  return '<div class="xp-ux-seats-grid">'+(controls||'<p>No supported seat controls were found for this vehicle.</p>')+'</div>';
 }
 xpPortPanel(){
   const status=this.xpLive('sensor','slow_charge_port')||this.xpLive('sensor','charge_port');
   const readable=this.xpActionState('port');
   const portValue=String(status?.state?.state??'').trim().toLowerCase();
   const msg=readable!==null?(readable==='open'?'Flap open':'Flap closed')
     :portValue==='connected'?(this.bool('plugged')===true?'Cable connected • Do not close the flap':'Connected reported • Cable connection unverified')
     :'Flap status unavailable';
   return '<div class="xp-ux-port-panel"><div class="xp-ux-port-state">'+xpIcon('plug',34)+
     '<div><strong>Charging port flap</strong><small>'+xpEsc(msg)+'</small></div></div>'+
     '<div class="xp-ux-port-actions">'+this.xpToggleButton('port')+'</div>'+
     '<p class="xp-ux-note">One tap toggles the charging flap according to Xpengtk status. No cable release.</p></div>';
 }
 xpAccessAllowed(){
   const opt=this.vehicle()?.enable_access_controls??this._config.enable_access_controls??false;
   return opt===true||opt==='true';
 }
 xpDoorsPanel(){
   const entry=this.xpLive('lock','door_lock');
   const doors=[['driver_door','Driver door'],['passenger_door','Passenger door'],['rear_left_door','Rear left'],['rear_right_door','Rear right']];
   const status=doors.map(([key,label])=>{
     const e=this.xpLive('binary_sensor',key);if(!e)return '';
     return '<div class="xp-ux-access-state"><span>'+label+'</span><strong>'+
       (e.state.state==='on'?'Open':e.state.state==='off'?'Closed':xpEsc(e.state.state))+'</strong></div>';
   }).join('');
   return '<div class="xp-ux-access-panel"><div class="xp-ux-access-head">'+xpIcon('lock',36)+
     '<div><h3>Vehicle locking</h3><p>'+xpEsc(entry?.state?.state||'Unavailable')+'</p></div></div>'+
     '<div class="xp-ux-access-states">'+status+'</div><div class="xp-ux-access-buttons">'+
     this.xpToggleButton('doors')+'</div>'+
     '<p class="xp-ux-note">Lock/unlock uses a single tap according to state. Unlocking requires Access permission.</p></div>';
 }
 xpWindowsPanel(){
   const status=this.xpActionState('windows');
   return '<div class="xp-ux-access-panel"><div class="xp-ux-access-head">'+xpIcon('car',36)+
     '<div><h3>Windows</h3><p>'+xpEsc(status===null?'Status unknown':status==='open'?'Open':'Closed')+'</p></div></div>'+
     '<div class="xp-ux-access-buttons">'+this.xpToggleButton('windows')+'</div>'+
     '<p class="xp-ux-note">Opening windows requires Access permission. No command is sent with unknown status.</p></div>';
 }
 xpTrunkPanel(){
   const state=this.xpActionState('trunk');
   const status=state==='open'?'Open':state==='closed'?'Closed':'Unknown';
   return '<div class="xp-ux-access-panel"><div class="xp-ux-access-head">'+xpIcon(state==='closed'?'trunk_open':state==='open'?'trunk_close':'trunk',36)+
     '<div><h3>The tailgate</h3><p>Current status: '+xpEsc(status)+'</p></div></div>'+
     '<div class="xp-ux-access-buttons">'+this.xpToggleButton('trunk')+'</div>'+
     '<p class="xp-ux-note">Opening the tailgate requires Access permission. No command is sent with unknown status.</p></div>';
 }
 xpMapPanel(){
   const location=this.xpLive('device_tracker','location');
   const horn=this.xpLive('button','honk_horn');
   const lights=this.xpLive('button','flash_lights');
   return '<div class="xp-ux-map-panel"><div class="xp-ux-map-stage" role="region" aria-label="Vehicle location map" data-xp-map-host>'
    +(location?'Loading map…':'Vehicle location Unavailable')+'</div>'
    +'<div class="xp-ux-map-actions">'
    +'<button type="button" data-xp-map-action="honk_horn" '+(horn?'':'disabled')
    +'>'+xpIcon('horn',20)+' Horn</button>'
    +'<button type="button" data-xp-map-action="flash_lights" '+(lights?'':'disabled')
    +'>'+xpIcon('flash',20)+' Flash lights</button>'
    +'<button class="xp-map-native-details" type="button" data-xp-map-details '+(location?'':'disabled')+'>'
    +xpIcon('pin',18)+' Location details in Home Assistant</button></div></div>';
 }

 xpRealisticCable(){
  return String(this.assetSpec?.()?.src||'').includes(XP_G6_CABLE_ART);
 }
 xpLayoutCable(){
  const host=this.shadowRoot?.querySelector?.('[data-xp-cable-host]');
  if(!host||typeof host.getBoundingClientRect!=='function')return;
  const car=this.shadowRoot.querySelector('img.xp-car');
  const station=this.shadowRoot.querySelector('.xp-xpeng-pedestal image')||this.shadowRoot.querySelector('.xp-xpeng-pedestal');
  if(!car||!station)return;
  if(!car.complete||!car.naturalWidth){
    if(!car._xpCableWait){car._xpCableWait=true;car.addEventListener('load',()=>{car._xpCableWait=false;this.xpLayoutCable();},{once:true});}
    return;
  }
  const H=host.getBoundingClientRect(),C=car.getBoundingClientRect(),P=station.getBoundingClientRect();
  if(!H.width||!H.height||!C.width||!P.width)return;
  const rel=b=>({x:b.x-H.x,y:b.y-H.y,width:b.width,height:b.height});
  const carBox=xpContainBox(rel(C),[car.naturalWidth,car.naturalHeight]);
  const mode=this.xpChargingActive()?'charging':'connected';
  const key=[H.width,H.height,carBox.x,carBox.y,carBox.width,P.x-H.x,P.y-H.y,P.width,P.height].map(v=>Math.round(v)).join(',')+mode;
  if(host.getAttribute('data-xp-cable-key')===key&&host.firstChild)return;
  host.setAttribute('viewBox','0 0 '+H.width.toFixed(1)+' '+H.height.toFixed(1));
  host.setAttribute('data-xp-cable-key',key);
  host.setAttribute('data-xp-cable-mode',mode);
  host.innerHTML=xpCableSvg(xpCableGeometry(carBox,rel(P)),mode,'live');
 }
 xpFitModalContent(){
   const modal=this.shadowRoot?.querySelector?.('.xp-ux-modal');
   const area=modal?.querySelector?.('.xp-ux-modal-content');
   const inner=area?.querySelector?.('.xp-ux-modal-content-inner');
   if(!inner||!area)return;
   // Map and diagnostic list already fill via flex. Never resize their internals.
   if(this._xpPanel==='map'||(this._xpPanel==='extras'&&this._xpExtraSection==='diagnostics')){
     inner.style.zoom='';inner.style.width='';return;
   }
   // An in-page explanation must never force the physical cabin photo or
   // control buttons to shrink. These panels scroll at their own modal surface.
   const isNarrow=modal.getBoundingClientRect().width<850;
   if(isNarrow&&this._xpPanel&&!(this._xpPanel==='extras'&&this._xpExtraSection==='diagnostics')){
     inner.style.zoom='';inner.style.width='100%';inner.dataset.xpFitScale='1';
     return;
   }
   inner.style.zoom='1';inner.style.width='100%';
   const available=area.clientHeight,needed=inner.scrollHeight;
   if(!available||!needed||needed<=available+1){inner.dataset.xpFitScale='1';return;}
   const ratio=Math.max(.62,Math.min(1,(available-3)/needed));
   inner.style.zoom=String(ratio);
   inner.style.width='100%'; // Never expand modal contents horizontally when scaling for height.
   inner.dataset.xpFitScale=String(ratio);
 }
 xpWarmMapHelpers(){
   // Warm the native Home Assistant map helper code once, before first Location tap.
   // Do not attach a map or retrieve any new location coordinates in the background.
   if(typeof window==='undefined'||typeof window.loadCardHelpers!=='function')return Promise.resolve(null);
   if(!XP_MAP_HELPERS_PROMISE){
     XP_MAP_HELPERS_PROMISE=Promise.resolve().then(()=>window.loadCardHelpers()).catch(()=>{
       XP_MAP_HELPERS_PROMISE=null;return null;
     });
   }
   return XP_MAP_HELPERS_PROMISE;
 }

 xpMapDisplayHass(gps){
   const original=this._hass;
   const state=original?.states?.[gps.id]||gps.state;
   if(!original||!state)return original;
   const attributes={...(state.attributes||{}),icon:'mdi:car-back'};
   delete attributes.entity_picture;
   const presented={...state,attributes};
   return {...original,states:{...original.states,[gps.id]:presented}};
 }
 xpCenterMapOnVehicle(map,gps){
   const attrs=gps?.state?.attributes||{};
   if(attrs.latitude==null||attrs.longitude==null)return;
   const lat=Number(attrs.latitude),lon=Number(attrs.longitude),zoom=16;
   if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return;
   if(typeof window==='undefined')return;
   const fit=()=>{
     if(this._xpPanel!=='map'||this._xpMapElement!==map)return false;
     const host=this.shadowRoot?.querySelector?.('[data-xp-map-host]');
     if(!host||!host.contains?.(map))return false;
     const surface=map.shadowRoot?.querySelector?.('ha-map')||map.querySelector?.('ha-map');
     const engine=surface?._map||surface?.map||map?._map;
     const region=surface||map;
     if((region.getBoundingClientRect?.().width||host.getBoundingClientRect?.().width||0)<20)return false;
     engine?.resize?.();engine?.invalidateSize?.({pan:false});
     if(typeof surface?.setView==='function'){surface.setView([lat,lon],zoom);return true;}
     if(typeof engine?.setView==='function'){engine.setView([lat,lon],zoom,{animate:false});return true;}
     if(typeof engine?.jumpTo==='function'){engine.jumpTo({center:[lon,lat],zoom});return true;}
     if(typeof engine?.flyTo==='function'){engine.flyTo({center:[lon,lat],zoom,essential:false,duration:0});return true;}
     // A mounted map element is not proof of a centered camera.
     return false;
   };
   let attempts=0;
   const attempt=()=>{
     if(this._xpPanel!=='map'||this._xpMapElement!==map)return;
     if(fit()){
       this._xpMapNeedsCenter=false;
       // HA draws the vehicle as a pin whose tip sits on the GPS point, so the visible
       // car badge would sit above the middle. Nudge the camera once the marker is placed.
       const surface=map.shadowRoot?.querySelector?.('ha-map')||map.querySelector?.('ha-map');
       const nudge=()=>{if(this._xpPanel==='map'&&this._xpMapElement===map)this.xpCenterMapOnMarker(surface);};
       if(typeof window.requestAnimationFrame==='function')window.requestAnimationFrame(()=>window.requestAnimationFrame(nudge));
       else nudge();
       if(typeof window.setTimeout==='function')window.setTimeout(nudge,450);
       return;
     }
     if(++attempts<12&&typeof window.setTimeout==='function')
       window.setTimeout(attempt,Math.min(1200,150+attempts*110));
   };
   if(typeof window.requestAnimationFrame==='function')
     window.requestAnimationFrame(()=>window.requestAnimationFrame(attempt));
   else attempt();
 }
 xpCenterMapOnMarker(surface){
   // Center the visible marker badge (not the pin tip) inside the native map viewport.
   const root=surface?.shadowRoot;
   const engine=surface?._engine;
   const raw=engine?._map||engine?.map||surface?._map||surface?.leafletMap;
   if(!root||!raw||typeof raw.panBy!=='function')return false;
   const view=root.querySelector?.('canvas')||root.querySelector?.('#map');
   const marker=root.querySelector?.('ha-entity-marker');
   if(!view||!marker)return false;
   const v=view.getBoundingClientRect?.(),m=marker.getBoundingClientRect?.();
   if(!v||!m||!v.width||!v.height||!m.width)return false;
   const scale=(view.offsetWidth&&v.width)?v.width/view.offsetWidth:1;
   const dx=((m.left+m.width/2)-(v.left+v.width/2))/(scale||1);
   const dy=((m.top+Math.min(m.width,m.height||m.width)/2)-(v.top+v.height/2))/(scale||1);
   if(!Number.isFinite(dx)||!Number.isFinite(dy))return false;
   if(Math.abs(dx)<1.5&&Math.abs(dy)<1.5)return true;
   // Ignore a marker that is clearly elsewhere; that means the camera is not on the vehicle yet.
   if(Math.abs(dx)>v.width/2||Math.abs(dy)>v.height/2)return false;
   raw.panBy([dx,dy],{animate:false,duration:0});
   return true;
 }
 async xpMountMap(){
   if(this._xpPanel!=='map')return;
   const host=this.shadowRoot?.querySelector?.('[data-xp-map-host]');
   const gps=this.xpLive('device_tracker','location');
   if(!host||!gps)return;
   try{
     // Retain the actual HA map card instance and tiles across sensor updates.
     // Recreating Leaflet with innerHTML on each HA hass tick causes flashing.
     if(this._xpMapElement&&this._xpMapEntityId===gps.id){
       this._xpMapElement.hass=this.xpMapDisplayHass(gps);
       if(!host.contains?.(this._xpMapElement))host.replaceChildren(this._xpMapElement);
       if(this._xpMapNeedsCenter)this.xpCenterMapOnVehicle(this._xpMapElement,gps);
       return;
     }
     const helper=await this.xpWarmMapHelpers();
     if(!helper){host.textContent=xpLocalizeMarkup('The built-in map is currently unavailable in this card.',this._hass);return;}
     if(this._xpPanel!=='map'||!this.shadowRoot?.contains?.(host)||
        this.xpLive('device_tracker','location')?.id!==gps.id)return;
     const map=helper.createCardElement({type:'map',entities:[{entity:gps.id,label_mode:'icon',focus:true}],
       default_zoom:16,auto_fit:true,fit_zones:false,hours_to_show:0,theme_mode:'dark',aspect_ratio:'4:3'});
     // Grid layout makes HA fill the modal stage instead of a fixed 4:3 box that the
     // stage crops on wide screens (which pushed the vehicle below the visible area).
     map.layout='grid';
     map.hass=this.xpMapDisplayHass(gps);
     this._xpMapElement=map;this._xpMapEntityId=gps.id;
     this._xpMapNeedsCenter=true;
     const at=gps.state?.attributes||{};this._xpMapCoords=at.latitude+','+at.longitude;
     host.replaceChildren(map);
     this.xpCenterMapOnVehicle(map,gps);
   }catch(err){
     host.textContent=xpLocalizeMarkup('The map is unavailable in this card. Open the vehicle location details below.',this._hass);
   }
 }
 xpModal(){
   if(!this._xpPanel||(!this.xpUiEnabled()&&!['maintenance','map'].includes(this._xpPanel)))return '';
   const page=this._xpPanel;
   if(!['climate','port','doors','windows','trunk','map','maintenance','charge_controls','charge_schedule','extras'].includes(page))return '';
   const labels={climate:'Climate control',port:'Charging port',doors:'Doors',windows:'Windows',charge_controls:'Charge limit',charge_schedule:'Charge schedule',maintenance:'Vehicle maintenance',trunk:'Tailgate',map:'Vehicle location',extras:'More options'};
   let body='';
   if(page==='climate'){
     body='<div class="xp-climate-layout">'+
       '<section class="xp-ux-climate-bottom" aria-label="Climate controls">'+
       this.xpTempControl()+this.xpClimatePrimaryControls()+this.xpFanControl()+
       this.xpClimateFeatures()+'</section>'+
       this.xpCabinView()+'</div>';
   }else if(page==='charge_controls')body='<div class="xp-ux-charging-panel">'+this.xpChargeLimitPanel()+'</div>';
   else if(page==='charge_schedule')body=this.xpChargeSchedulesPanel();
   else if(page==='maintenance')body=this.xpMaintenancePanel();
   else if(page==='port')body=this.xpPortPanel();
   else if(page==='doors')body=this.xpDoorsPanel();
   else if(page==='windows')body=this.xpWindowsPanel();
   else if(page==='trunk')body=this.xpTrunkPanel();
   else if(page==='map')body=this.xpMapPanel();
   else if(page==='extras')body=this.xpExtrasPanel();
   return '<section class="xp-ux-modal xp-ux-modal-'+page+(page==='charge_controls'||page==='charge_schedule'?' xp-charge-compact-modal':'')+'" role="dialog" aria-modal="true" aria-label="'+labels[page]+'" dir="rtl">'
    +'<header class="xp-ux-modal-head"><button type="button" data-xp-close aria-label="'+(this._xpNavStack?.length?'Back to previous screen':'Back to dashboard')+'">'+xpIcon('back',24)+'</button>'
    +'<h2>'+labels[page]+'</h2></header>'
    +'<div class="xp-ux-modal-content"><div class="xp-ux-modal-content-inner">'+this.xpModalGuide(page)+body+'</div></div>'+(this._xpNotice?'<p class="xp-ux-notice" role="status">'+xpEsc(this._xpNotice)+'</p>':'')
    +'</section>';
 }

 xpMaintenancePanel(){
   // Display only real mapped Home Assistant vehicle values.
   const maintenance=this.xpLive('sensor','maintenance');
   const odometer=this.xpLive('sensor','odometer');
   const identity=this.xpLive('sensor','vehicle_identity');
   const attrs=maintenance?.state?.attributes||{};
   const info=identity?.state?.attributes||{};
   const line=(label,value,unit='')=>{
     if(value===null||value===undefined||!String(value).trim()||XP_INVALID.has(String(value).toLowerCase()))return '';
     return '<div class="xp-maint-service-row"><span>'+xpEsc(label)+'</span><b dir="auto">'+xpEsc(value)+(unit?' <small>'+xpEsc(unit)+'</small>':'')+'</b></div>';
   };
   const service=line('Next service',maintenance?.state?.state)
       +line('Service date',attrs.next_date)
       +line('Days remaining',attrs.days_remaining)
       +line('Distance remaining',attrs.km_remaining,'km');
   const details=line('Total distance',odometer?.state?.state,odometer?.state?.attributes?.unit_of_measurement||'')
       +line('Model',info.model_family||info.vehicle_type_name)
       +line('Model year',info.model_year)
       +line('Masked VIN',info.vin_masked);
   return '<div class="xp-maintenance-page xp-tpms-only xp-maintenance-v4"><div class="xp-maintenance-split">'+
    '<section class="xp-maintenance-tires"><h3>Tire pressure · All four tires</h3>'+this.tireScreen(false)+
    '<p class="xp-ux-note xp-tire-source-note">Tire data is provided by Home Assistant; units are configured in the card settings.</p></section>'+
    '<section class="xp-maintenance-service" aria-label="Live vehicle service data">'+
     '<h3>Vehicle maintenance</h3><div class="xp-maint-service-group"><h4>Next service</h4>'+
       (service||'<p class="xp-ux-note">No upcoming service data is currently available from the integration.</p>')+'</div>'+
     '<div class="xp-maint-service-group"><h4>Vehicle details</h4>'+
       (details||'<p class="xp-ux-note">Vehicle details are currently unavailable.</p>')+'</div>'+
    '</section></div></div>';
 }

 xpChargeLimitPanel(){
   // A focused slider, not an unrelated port/stop-charging page. Write only
   // when the real Xpengtk number entity exists with numeric current state.
   const entity=this.xpLive('number','charge_limit_control');
   const current=Number(entity?.state?.state);
   if(!entity||!Number.isFinite(current))
     return '<p class="xp-ux-note" role="status">Charging limit is currently unavailable through the integration.</p>';
   const attrs=entity.state.attributes||{};
   const min=Number.isFinite(Number(attrs.min))?Number(attrs.min):50;
   const max=Number.isFinite(Number(attrs.max))?Number(attrs.max):100;
   const step=Number.isFinite(Number(attrs.step))&&Number(attrs.step)>0?Number(attrs.step):5;
   const currentLimit=this.number('current_limit');
   const currentLimitRow=currentLimit===null?'':'<div class="xp-extra-line"><span>AC current limit</span><b>'+xpEsc(xpNum(currentLimit))+' A</b></div>';
   return currentLimitRow+'<label class="xp-ux-charge-limit xp-charge-compact-limit"><span>Charge limit <b>'+
     xpEsc(xpNum(current))+'%</b></span><input type="range" data-xp-range="charge_limit_control" min="'+
     min+'" max="'+max+'" step="'+step+'" value="'+current+'" aria-label="Charge limit">'+
     '</label><p class="xp-ux-note">Changes are sent to Home Assistant only after selecting a slider value. Confirm the vehicle accepted it.</p>';
 }
 xpChargeSchedulesPanel(){
   const start=this.xpLive('sensor','charge_schedule_start');
   const end=this.xpLive('sensor','charge_schedule_end');
   const row=(label,v)=>'<div class="xp-extra-line"><span>'+label+'</span><b>'+xpEsc(v)+'</b></div>';
   return '<div class="xp-ux-charge-schedule">'+
     row('Charging start time',start?.state?.state||'—')+
     row('Charging end time',end?.state?.state||'—')+
     '<p class="xp-ux-note">Xpengtk provides read-only charging schedules. Schedule changes are not supported.</p></div>';
 }

 xpExtraLive(domain,suffix){return this.xpLive(domain,suffix);}
 xpExtraValue(domain,suffix){
   const e=this.xpExtraLive(domain,suffix);
   return e?xpEsc(e.state.state):'—';
 }
 xpExtraLine(label,domain,suffix,unit=''){
   const e=this.xpExtraLive(domain,suffix);
   if(!e)return '';
   const u=unit||e.state.attributes?.unit_of_measurement||'';
   return '<div class="xp-extra-line"><span>'+xpEsc(label)+'</span><b>'
     +xpEsc(e.state.state)+(u?' <small>'+xpEsc(u)+'</small>':'')+'</b></div>';
 }
 xpExtraNumber(label,suffix){
   const e=this.xpExtraLive('number',suffix);
   if(!e)return '';
   const attrs=e.state.attributes||{},now=Number(e.state.state);
   const min=Number(attrs.min),max=Number(attrs.max),step=Number(attrs.step);
   if(!Number.isFinite(now)||!Number.isFinite(min)||!Number.isFinite(max)||!Number.isFinite(step)||step<=0)return '';
   return '<label class="xp-extra-range"><span>'+xpEsc(label)+' <b>'+xpEsc(now)
     +'</b></span><input type="range" data-xp-range="'+xpEsc(suffix)
     +'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+now
     +'" aria-label="'+xpEsc(label)+'"></label>';
 }
 xpExtraAction(label,action,domain,suffix,restricted=false){
   const e=this.xpExtraLive(domain,suffix);
   if(!e)return '';
   const disabled=restricted&&!this.xpAccessAllowed();
   return '<button type="button" class="xp-extra-action" data-xp-extra-action="'+xpEsc(action)+'" '
     +(disabled?'disabled title="This action requires Access permission in the integration and card settings"':'')
     +'>'+xpEsc(label)+'</button>';
 }
 xpExtraSectionContent(section){
   if(section==='diagnostics')return this.xpSensorDiagnosticsPanel();
   if(section==='security'){
     const guard=this.xpExtraLive('switch','sentinel_switch');
     let out=this.xpExtraLine('X-Guard','switch','sentinel_switch');
     if(guard?.state.state==='off')out+=this.xpExtraAction('Enable X-Guard','guard_on','switch','sentinel_switch');
     else if(guard?.state.state==='on')out+=this.xpExtraAction('Disable X-Guard','guard_off','switch','sentinel_switch',true);
     out+=this.xpExtraNumber('Security sensitivity','sentinel_sensitivity_control');
     return out||'<p>No security entities are available for this vehicle.</p>';
   }
   if(section==='energy'){
     const lines=[
       ['7-day average consumption','energy_consumption_7_day_avg'],
       ['Parked energy consumption','parked_consumption'],
       ['Last charge energy','last_charge_energy'],
       ['Last charge duration','last_charge_duration'],
       ['Range added during last charge','last_charge_range_added'],
       ['Total distance','odometer']
     ].map(([title,key])=>this.xpExtraLine(title,'sensor',key)).join('');
     return lines||'<p>Energy data is currently unavailable.</p>';
   }
   if(section==='schedule'){
     const schedule=this.xpExtraLive('sensor','hvac_schedules');
     const calendar=this.xpExtraLive('calendar','hvac_schedule_calendar');
     let out=schedule?this.xpExtraLine('Configured schedules','sensor','hvac_schedules'):'';
     const items=schedule?.state.attributes?.schedules;
     if(Array.isArray(items)){
       out+=items.slice(0,8).map(x=>{
         if(!x||typeof x!=='object')return '';
         const time=x.start_time||'—',days=Array.isArray(x.days)?x.days.join(', '):'';
         const id=x.appointment_id==null?'':String(x.appointment_id);
         const control=id?this.xpLive('switch','hvac_schedule_'+id):null;
         const active=control?.state.state==='on';
         const available=control&&['on','off'].includes(control.state.state);
         return '<div class="xp-extra-schedule-line"><div class="xp-extra-line"><span>'
           +xpEsc(days||'Schedule climate')+'</span><b>'+xpEsc(time)+'</b></div>'
           +(available?'<button type="button" class="xp-extra-schedule-toggle" data-xp-hvac-schedule="'
             +xpEsc(id)+'" aria-label="'+(active?'Disable schedule':'Enable schedule')+'">'
             +(active?'On · Disable':'Off · Enable')+'</button>':'')
           +'</div>';
       }).join('');
     }
     if(calendar)out+='<button type="button" class="xp-extra-action" data-xp-extra-detail="calendar">View climate schedules</button>';
     return out||'<p>No climate schedule calendar is available through the integration; no schedule is simulated.</p>';
   }
   if(section==='power'){
     const power=this.xpExtraLive('switch','trunk_power_switch');
     let out=this.xpExtraLine('Tailgate power outlet','switch','trunk_power_switch');
     if(power?.state.state==='off')out+=this.xpExtraAction('Enable V2L outlet','v2l_on','switch','trunk_power_switch');
     else if(power?.state.state==='on')out+=this.xpExtraAction('Disable V2L outlet','v2l_off','switch','trunk_power_switch');
     out+=this.xpExtraNumber('Auto-off timer (minutes)','trunk_power_timer_control');
     return out||'<p>V2L controls are not available for this model or permissions.</p>';
   }
   if(section==='maintenance'){
     const maintenance=this.xpExtraLive('sensor','maintenance');
     let out=this.xpExtraLine('Next service','sensor','maintenance');
     if(maintenance){
       const attrs=maintenance.state.attributes||{};
       for(const [field,label] of [['next_date','Service date'],['days_remaining','Days remaining'],
         ['km_remaining','Distance remaining']]){
         const v=attrs[field];
         if(v!==null&&v!==undefined&&v!=='')out+='<div class="xp-extra-line"><span>'+label+'</span><b>'+xpEsc(v)+'</b></div>';
       }
       out+='<button type="button" class="xp-extra-action" data-xp-extra-detail="maintenance">Maintenance details in Home Assistant</button>';
     }
     return this.xpMaintenancePanel();
   }
   if(section==='updates'){
     const version=this.xpExtraLive('sensor','xos_version');
     const status=this.xpExtraLive('sensor','ota_upgrade');
     const auto=this.xpExtraLive('switch','auto_upgrade_switch');
     let out='<div class="xp-ota-summary">';
     if(version)out+=this.xpExtraLine('XOS version','sensor','xos_version');
     if(status)out+=this.xpExtraLine('Software update status','sensor','ota_upgrade');
     out+='</div><div class="xp-ota-actions">';
     if(auto&&['on','off'].includes(auto.state.state))
       out+=this.xpExtraAction(auto.state.state==='on'?'Disable automatic updates':'Enable automatic updates',
         auto.state.state==='on'?'ota_off':'ota_on','switch','auto_upgrade_switch');
     // No confirmed API command exists to check for updates on demand.
     out+='<span class="xp-ota-status" role="status">Update status is shown above</span></div>';
     return out;
   }
   return '';
 }
 xpSensorDiagnosticsPanel(){
  const states=this._hass?.states||{};
  // Registry rows are already restricted to exactly one selected XPENG device.
  // When HA denies registry access, use the explicitly configured prefix or an
  // unambiguous single-car prefix. Never list another car as part of this one.
  const registry=Array.isArray(this._xpengEntities)?this._xpengEntities:[];
  const ids=registry.length?registry.map(x=>x.entity_id).filter(Boolean)
    :Object.keys(states).filter(id=>/^(?:sensor|binary_sensor|button|number|select|switch|lock|climate|device_tracker|calendar|image)\./.test(id)
      &&this.xpPrefixes().some(prefix=>id.split('.')[1]?.startsWith(prefix+'_')));
  const entries=[...new Set(ids)].sort();
  if(!entries.length)return '<p>No Xpengtk entities detected. Check the connection, VIN prefix and Entity Registry permissions.</p>';
  const unknown=entries.filter(id=>!states[id]||['unavailable','unknown','none'].includes(String(states[id].state).toLowerCase())&& !id.startsWith('button.'));
  const ok=entries.length-unknown.length;
  const line=id=>{
   const entity=states[id],state=entity?.state;
   const status=!entity?'Missing':id.startsWith('button.')&&state==='unknown'?'Action button'
     :state==='unavailable'||state==='unknown'||state==='none'?'Unavailable':String(state??'Missing');
   return '<div class="xp-extra-line xp-entity-diagnostic"><span dir="ltr" tabindex="0" title="'+xpEsc(id)+'" aria-label="'+xpEsc(id)+'">'+xpEsc(id)+'</span><b>'+
     xpEsc(status)+'</b></div>';
  };
  return '<div class="xp-entity-diagnostics"><p role="status">Found '+entries.length+
    ' vehicle entities • '+ok+' available or actions • '+unknown.length+' unavailable</p>'+
    '<div class="xp-diagnostics-scroll" role="region" aria-label="Xpengtk entity list">'+
    entries.map(line).join('')+'</div>'+
    '<p class="xp-ux-note">An unavailable sensor cannot be fixed by the card. Check Xpengtk. Action buttons do not report a normal state.</p></div>';
 }

 // Guide copy is intentionally separate from sensor mappings and service
 // actions. Values are read from real HA entities, never invented.
 xpGuideNumber(suffix,unit=''){
   const entity=this.xpExtraLive('number',suffix);
   const raw=entity?.state?.state;
   if(!entity||!Number.isFinite(Number(raw)))return 'Current value: Unavailable. Range: Not provided by the integration.';
   const attributes=entity.state.attributes||{};
   const min=attributes.min===null||attributes.min===undefined?null:Number(attributes.min);
   const max=attributes.max===null||attributes.max===undefined?null:Number(attributes.max);
   const format=value=>xpEsc(xpNum(value))+(unit?' '+xpEsc(unit):'');
   return 'Current: '+format(Number(raw))+
     ' · Minimum: '+(Number.isFinite(min)?format(min):'Not provided')+
     ' · Maximum: '+(Number.isFinite(max)?format(max):'Not provided');
 }
 xpGuidePanel(title,description,specification='',note=''){
   const copy='<strong>'+xpEsc(title)+'</strong><p>'+xpEsc(description)+'</p>';
   const spec=specification?'<div class="xp-help-spec">'+specification+'</div>':'';
   const detail=note?'<small>'+xpEsc(note)+'</small>':'';
   return '<aside class="xp-help-intro" aria-label="Function explanation">'+copy+spec+detail+'</aside>';
 }
 xpExtraSectionGuide(section){
   const s={
     security:['What is X-Guard?','X-Guard is the vehicle security monitoring mode. The switch enables or disables this function. Sensitivity is a separate setting: the minimum is the lowest supported setting and the maximum is the highest.','The exact events detected at each level are determined by XPENG firmware.'],
     schedule:['Climate schedules','Shows the climate schedules reported by the integration. You can enable or disable an individual schedule only if its corresponding Xpengtk switch is available.','Schedule count and time limits are not supplied as a numeric control range.'],
     energy:['Energy data','Shows reported energy consumption, parked consumption and the latest charging session. These values are read-only measurements, not selectable settings.','Measurements and their units depend on the available Xpengtk sensors.'],
     power:['Vehicle-to-load (V2L)','Controls the existing tailgate power outlet if Xpengtk exposes a switch. The timer sets when that outlet turns off automatically; it does not change the outlet power rating.','Use the car manufacturer’s safety instructions for connected appliances.'],
     maintenance:['Maintenance information','Shows service data reported by the vehicle. Odometer and dates are informational values; there is no editable minimum or maximum.','Service intervals come from the integration and vehicle, not from this card.'],
     updates:['Software updates','XOS version identifies the firmware currently reported by the vehicle. Update status is read-only information from Xpengtk. Automatic updating is adjustable only if a supported switch is available.','Disabling automatic updates does not uninstall software. No verified Check for Updates command is exposed by this integration.'],
     diagnostics:['Entity diagnostics','Lists the entities mapped to this car and their current Home Assistant states, including unknown and unavailable sensors.','Read-only diagnostic information; no minimum or maximum applies.']
   }[section];
   if(!s)return '';
   let spec='Read-only / State: See live entities';
   if(section==='security')spec=this.xpGuideNumber('sentinel_sensitivity_control');
   if(section==='power')spec='Auto-off timer: '+this.xpGuideNumber('trunk_power_timer_control','min');
   if(section==='schedule')spec='Individual schedules: Off / On when an entity is available';
   if(section==='updates')spec='Automatic updates: Off / On when an entity is available';
   if(section==='maintenance')spec='Service distance and time: values from the vehicle, not user-selectable limits';
   return this.xpGuidePanel(s[0],s[1],xpEsc(spec),s[2]);
 }
 xpModalGuide(page){
   const guide={
     climate:['Climate controls','Climate power, AUTO, target temperature and fan settings operate only with mapped Home Assistant entities. Seat and steering-wheel controls cycle the supported levels directly on the cabin image.','Fan and temperature limits depend on the available entities.'],
     charge_controls:['Charge limit','Sets the target maximum battery percentage for charging. A lower limit stops at a lower target SOC; a higher limit allows a higher target SOC.','Changes are sent to Home Assistant and should be confirmed in the vehicle.'],
     charge_schedule:['Charging schedule','Displays the charging start and end times published by Xpengtk. This page does not invent an unsupported schedule editing action.','Read-only start and end times; no editable numeric limits.'],
     maintenance:['Tire pressure and vehicle maintenance','Four live TPMS values appear around the original vehicle image. The next-service, odometer and vehicle details are displayed only when their Home Assistant entities report them.','Tire pressure units come from card settings; no universal minimum or maximum is assumed. Service dates and mileage are never invented.'],
     port:['Charge port','Opens or closes the charge port when the vehicle reports a known state and the corresponding command exists.','Do not close the port while a cable is connected.'],
     doors:['Door locks','The action changes with the live state: Unlock when locked and Lock when unlocked. If the state is unknown, the action is unavailable.','Access permission may be required for unlocking.'],
     windows:['Windows','Shows the currently available open/close action for the vehicle windows. The command depends on a known sensor state.','No intermediate opening percentage is assumed unless the integration exposes one.'],
     trunk:['Tailgate','Opens or closes the trunk according to the reported state and available command.','Keep people and objects clear of the moving tailgate.'],
     map:['Vehicle location','Displays the position reported by the configured vehicle tracker using the native Home Assistant map.','Horn and flash actions appear only when their matching entities are supported.']
   }[page];
   if(!guide)return '';
   let spec='';
   if(page==='charge_controls')spec=this.xpGuideNumber('charge_limit_control','%');
   if(page==='climate'){
     const entity=this.xpLive('climate','cabin_climate');
     const attrs=entity?.state?.attributes||{};
     const lo=attrs.min_temp===undefined?'Not provided':xpNum(attrs.min_temp);
     const hi=attrs.max_temp===undefined?'Not provided':xpNum(attrs.max_temp);
     spec='Temperature: Min '+lo+' °C · Max '+hi+' °C (integration values)';
   }
   if(['doors','windows','trunk','port'].includes(page))spec='State: Open / Closed; actions require real sensor feedback';
   if(page==='maintenance')spec='TPMS: '+['tire_fl','tire_fr','tire_rl','tire_rr'].filter(k=>this.tirePressureBar(k)!==null).length+'/4 live readings';
   if(page==='charge_schedule')spec='Editable range: None (read-only entities)';
   return this.xpGuidePanel(guide[0],guide[1],xpEsc(spec),guide[2]);
 }
 xpExtrasPanel(){
   const sections=[
     ['security','shield','X-Guard','Security sensitivity'],
     ['schedule','clock','Schedule climate','Existing schedules'],
     ['energy','gauge','Energy data','Consumption and charging history'],
     ['power','plug','V2L','Tailgate power'],
     ['maintenance','settings','Maintenance','Next service'],
     ['updates','refresh','Software updates','XOS and OTA'],
     ['diagnostics','info','Entity diagnostics','Sensors, states and Xpengtk IDs']
   ];
   const section=sections.find(x=>x[0]===this._xpExtraSection);
   if(section){
     return '<div class="xp-extra-body'+(section[0]==='diagnostics'?' xp-extra-diagnostics-layout':'')+'"><div class="xp-extra-heading"><strong>'+xpEsc(section[2])+'</strong></div>'
       +'<div class="xp-extra-details">'+this.xpExtraSectionGuide(section[0])+this.xpExtraSectionContent(section[0])+'</div>'
       +(['diagnostics','updates'].includes(section[0])?'':'<p class="xp-ux-note">Data comes from Xpengtk. Commands use Home Assistant and vehicle permissions.</p>')+'</div>';
   }
   return '<div class="xp-extra-body"><p class="xp-extra-subtitle">Additional vehicle options. The seven shortcuts remain on the home screen.</p>'
     +'<div class="xp-extra-grid">'+sections.map(([id,icon,title,detail])=>
       '<button type="button" class="xp-extra-tile" data-xp-extra-page="'+id+'">'
       +xpIcon(icon,30)+'<b>'+title+'</b><small>'+detail+'</small></button>').join('')
     +'</div></div>';
 }

 xpVehiclePanel(){
   // Display status only if Xpengtk provides the associated entity.
   const statuses=[
     ['lock','door_lock','Lock doors'],
     ['binary_sensor','windows','Windows'],
     ['binary_sensor','doors','Doors'],
     ['binary_sensor','trunk','Tailgate'],
     ['sensor','charge_port','Charging port'],
     ['binary_sensor','sentinel_mode','X-Guard state']
   ].map(([domain,suffix,label])=>{
     const e=this.xpLive(domain,suffix);
     if(!e)return '';
     const raw=e.state.state, state=domain==='lock'
       ?({locked:'Locked',unlocked:'Unlocked',locking:'Locking',unlocking:'Unlocking'}[raw]||raw)
       :domain==='binary_sensor'?({on:'On / Open',off:'Off / Closed'}[raw]||raw):raw;
     return '<article class="xp-ux-vehicle-state"><small>'+label+'</small><strong>'+xpEsc(state)+'</strong></article>';
   }).filter(Boolean).join('');
   // Safe / securing controls only; Access (unlock, open doors,
   // open trunk, open windows, disarm security) is deliberately not here.
   const buttons=[
      ['lock','lock','door_lock','Lock doors','lock'],
      ['button','press','close_windows','Close windows','car'],
      ['button','press','close_trunk','Close Trunk','car'],
      ['button','press','flash_lights','Flash lights','sun'],
      ['button','press','honk_horn','Honk horn','info']
   ].filter(([domain,service,suffix])=>!!this.xpLive(domain,suffix));
   const xGuard=this.xpLive('switch','sentinel_switch');
   if(xGuard?.state?.state==='off')buttons.push(['switch','turn_on','sentinel_switch','Enable X-Guard','shield']);
   const actionHtml=buttons.map(([domain,service,suffix,label,icon])=>
     '<button type="button" data-xp-vehicle="'+xpEsc(domain+'.'+service+'.'+suffix)+'">'
       +xpIcon(icon,18)+'<span>'+label+'</span></button>').join('');
   return '<div class="xp-ux-vehicle-panel">'
     +(statuses?'<div class="xp-ux-vehicle-statuses">'+statuses+'</div>':'')
     +(actionHtml?'<h3>Available actions</h3><div class="xp-ux-vehicle-buttons">'+actionHtml+'</div>':'<p>No commands are currently available through the integration.</p>')
     +'<p class="xp-ux-note">Unlock/open actions are hidden. Sensitive commands require confirmation and Xpengtk permissions.</p>'
     +'</div>';
 }
 xpChargeControls(){
  if(!this.xpUiEnabled())return '';
  const stop=this.xpLive('button','stop_charge');
  const limit=this.xpLive('number','charge_limit_control');
  const controls=[];
  if(stop)controls.push('<button class="xp-ux-charge-stop" type="button" data-xp-command="stop_charge">'+xpIcon('plug',19)+' Stop charging</button>');
  if(limit){
    const n=Number(limit.state.state),a=limit.state.attributes||{};
    if(Number.isFinite(n))controls.push('<label class="xp-ux-charge-limit"><span>Charge limit <b>'+xpEsc(xpNum(n))+'%</b></span>'
      +'<input type="range" data-xp-range="charge_limit_control" min="'+Number(a.min??50)+'" max="'+Number(a.max??100)+'" step="'+Number(a.step??5)+'" value="'+n+'" aria-label="Charge limit"></label>');
  }
  return controls.length?'<div class="xp-ux-charge-actions" dir="rtl">'+controls.join('')+'</div>':'';
 }
 xpDetails(suffix,domain){
  const entity=this.xpLive(domain,suffix);
  if(!entity)return;
  this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:entity.id},bubbles:true,composed:true}));
 }
 async xpMapDirectAction(suffix){
   if(!['honk_horn','flash_lights'].includes(suffix))return false;
   if(!this._xpMapPending)this._xpMapPending=new Set();
   if(this._xpMapPending.has(suffix))return false;
   if(!this.xpLive('button',suffix)||!this._hass?.callService)return false;
   this._xpMapPending.add(suffix);
   const b=this.shadowRoot?.querySelector?.('[data-xp-map-action="'+suffix+'"]');
   if(b){b.disabled=true;b.setAttribute('aria-busy','true');}
   try{return await this.xpSend('button','press',suffix,undefined,true);}
   finally{
     this._xpMapPending.delete(suffix);
     const current=this.shadowRoot?.querySelector?.('[data-xp-map-action="'+suffix+'"]');
     if(current){current.disabled=!this.xpLive('button',suffix);current.removeAttribute('aria-busy');}
   }
 }
 async xpSend(domain,service,suffix,value,verifiedDirectTap=false){
  const entity=this.xpLive(domain,suffix);
  if(!entity||typeof this._hass?.callService!=='function')return false;
  const data={entity_id:entity.id};
  if(service==='set_value')data.value=value;
  else if(service==='set_temperature')data.temperature=value;
  else if(service==='select_option')data.option=value;
  else if(service==='set_hvac_mode')data.hvac_mode=value;
  else if(service==='set_swing_mode')data.swing_mode=value;
  const sensitive=(domain==='lock'||suffix==='stop_charge'||suffix==='open_trunk'||suffix==='open_charge_port'||suffix==='close_charge_port'||suffix==='close_trunk'||suffix==='close_windows'||suffix==='open_windows'||suffix==='honk_horn'||suffix==='flash_lights'||suffix==='sentinel_switch'||suffix.startsWith('hvac_schedule_'));
  // One-tap means one click for verified status-driven lock/windows/flap actions.
  // Never bypass confirmation for arbitrary callers or other sensitive operations.
  const directAllowed=verifiedDirectTap&&(
    (domain==='lock'&&suffix==='door_lock'&&['lock','unlock'].includes(service))||
    (domain==='button'&&service==='press'&&
      ['open_windows','close_windows','open_charge_port','close_charge_port','open_trunk','close_trunk','honk_horn','flash_lights'].includes(suffix))
  );
  if((sensitive||['trunk_power_switch','auto_upgrade_switch','sentinel_sensitivity_control','trunk_power_timer_control'].includes(suffix))
     &&!directAllowed&&typeof window.confirm==='function'
     &&!window.confirm(xpLocalizeMarkup('Send this command to the vehicle?',this._hass)))return false;
  let succeeded=false;
  try{
    await this._hass.callService(domain,service,data);
    succeeded=true;
    this._xpNotice=''; // Normal success is silent; live sensor state is confirmation.
  }catch(err){
    this._xpNotice='Error sending command: '+(err?.message||'Try again');
  }
  this.render();
  return succeeded;
 }
 xpDoTemperature(direction){
  const c=this.xpLive('climate','cabin_climate');
  if(!c)return;
  const a=c.state.attributes||{};
  if(a.temperature===null||a.temperature===undefined||a.temperature==='')return;
  const now=Number(a.temperature),step=Number(a.target_temp_step)||.5;
  if(!Number.isFinite(now)||now<Number(a.min_temp??16)||now>Number(a.max_temp??32))return;
  const target=Math.round(Math.max(Number(a.min_temp??16),Math.min(Number(a.max_temp??32),now+direction*step))*10)/10;
  if(target!==now)this.xpSend('climate','set_temperature','cabin_climate',target);
 }

 // Explicit navigation stack: a modal opened from Climate, Extras or another
 // subpage returns to that exact source view, never directly to Home.
 xpNavigatePanel(panel,extraSection=null){
   const available=['climate','port','doors','windows','trunk','map','maintenance','charge_controls','charge_schedule','extras'];
   if(!available.includes(panel))return;
   const currentPanel=this._xpPanel||null,currentSection=this._xpExtraSection||null;
   if(panel===currentPanel&&(panel!=='extras'||extraSection===currentSection))return;
   if(currentPanel){
     const scrollTop=this.shadowRoot?.querySelector?.('.xp-ux-modal')?.scrollTop||0;
     this._xpNavStack.push({panel:currentPanel,extraSection:currentSection,seatFocus:this._xpSeatFocus||null,scrollTop});
   }else this._xpNavStack=[];
   this._xpPanel=panel;this._xpExtraSection=panel==='extras'?extraSection:null;
   if(panel==='map')this._xpMapNeedsCenter=true;
   this._xpSeatFocus=null;this._xpNotice='';
   this.render();
 }
 xpBackPanel(){
   const previous=this._xpNavStack?.pop();
   if(previous){
     this._xpPanel=previous.panel;
     if(previous.panel==='map')this._xpMapNeedsCenter=true;
     this._xpExtraSection=previous.extraSection;
     this._xpSeatFocus=previous.seatFocus;
   }else{
     this._xpPanel=null;this._xpExtraSection=null;this._xpSeatFocus=null;
     this._xpNavStack=[];
   }
   this._xpNotice='';
   this.render();
   if(previous){
     const modal=this.shadowRoot?.querySelector?.('.xp-ux-modal');
     if(modal)modal.scrollTop=previous.scrollTop||0;
   }
 }
 xpBackToHome(){
   this._xpPanel=null;this._xpExtraSection=null;this._xpSeatFocus=null;this._xpNavStack=[];
   this._xpManualCharging=false;this._xpChargingDismissed=this.xpChargingActive();
   this._xpNotice='';this.render();
 }
 connectedCallback(){if(this._hass)this.xpWarmMapHelpers();
  if(typeof ResizeObserver!=='undefined'&&!this._xpFitResizeObserver){
   this._xpFitResizeObserver=new ResizeObserver(()=>{this.xpFitModalContent();this.xpLayoutCable();});
  }if(!this._fullscreenHandler){this._fullscreenHandler=()=>{if(!document.fullscreenElement&&this._expanded){this._expanded=false;this.render();}};}document.addEventListener('fullscreenchange',this._fullscreenHandler);}
 disconnectedCallback(){this._xpFitResizeObserver?.disconnect();this._xpFitResizeObserver=null;this._xpObservedCard=null;if(this._fullscreenHandler)document.removeEventListener('fullscreenchange',this._fullscreenHandler);}
 toggleFullScreen(){this._expanded=!this._expanded;if(this._expanded&&this.requestFullscreen){this.requestFullscreen().catch(()=>{});}else if(!this._expanded&&document.fullscreenElement===this){document.exitFullscreen().catch(()=>{});}this.render();}
 setConfig(config){
  if(!config||typeof config!=='object')throw Error('XPENG card configuration required');
  if(config.prefix&&!/^[a-z0-9_]+$/.test(config.prefix))throw Error('XPENG prefix must be a slug');
  if(config.image_path&&!/^\/(?:local|hacsfiles)\/[a-zA-Z0-9/_-]+\/?$/.test(config.image_path))throw Error('Invalid local image_path');
  if(config.background_image&&!xpLocalArtworkPath(config.background_image))throw Error('Invalid local background_image');
  const v={prefix:'my_xpeng',year:'2026',model:'G6',trim:'core_plus_rwd',color:'graphite_gray',interior:'dark_gray',theme:'dark',...config};
  const next=xpNormalizeAppearance(v);
  const oldVehicle=JSON.stringify([this._config.prefix,this._config.model,this._config.year,this._config.xpeng_device_id,
    (this._config.vehicles||[]).map(x=>[x.prefix,x.model,x.year,x.xpeng_device_id])]);
  const nextVehicle=JSON.stringify([next.prefix,next.model,next.year,next.xpeng_device_id,
    (next.vehicles||[]).map(x=>[x.prefix,x.model,x.year,x.xpeng_device_id])]);
  // Editor-only changes (interior colour, image, appearance) must not collapse a
  // nested HVAC page. Switching to a different vehicle resets the navigation.
  if(oldVehicle!==nextVehicle){
    this._xpPanel=null;this._xpExtraSection=null;this._xpNavStack=[];this._xpSeatFocus=null;
  }
  if(oldVehicle!==nextVehicle)this._xpTogglePending=Object.create(null);
  this._config=next;
  if(oldVehicle!==nextVehicle){
    this._xpengRegistryLoaded=false;this._xpengByKey=null;this._xpengObservedStateIds=null;
    this._xpengEntities=[];this._xpengRegistryMessage=null;this._xpengRegistryRetryAfter=0;
  }
  this._infoOpen=false;this._tireOpen=false;this._xpManualCharging=false;this._xpChargingDismissed=false;this._xpLastActualCharging=false;
  this.ensureXpengRegistry();this.render();
 }
 set hass(hass){
  const oldCharging=this.xpChargingActive();
  const oldMapGps=this._xpPanel==='map'?this.xpLive('device_tracker','location')?.id:null;
  this._hass=hass;
  const currentStates=this._hass?.states||{};
  const cachedIds=Object.values(this._xpengByKey||{});
  const renamed=cachedIds.some(id=>this._xpengObservedStateIds?.has(id)&&!currentStates[id]);
  if(this._xpengRegistryLoaded&&renamed){
    this._xpengRegistryLoaded=false;this._xpengByKey=null;this._xpengObservedStateIds=null;
    this._xpengEntities=[];this._xpengRegistryMessage=null;
  }
  this.xpWarmMapHelpers();
  if(!this._xpengRegistryLoaded)this.ensureXpengRegistry();
  const actualCharging=this.xpChargingActive();
  if(actualCharging&&!this._xpLastActualCharging){
    this._xpChargingDismissed=false;this._xpManualCharging=false;
    this._xpPanel=null;this._xpSeatFocus=null;this._xpExtraSection=null;this._xpNavStack=[];
  }
  if(!actualCharging){
    this._xpChargingDismissed=false;
    // A completed/disconnected charge returns to the regular dashboard,
    // even if the user was viewing a small charging-only control overlay.
    if(['charge_controls','charge_schedule'].includes(this._xpPanel)){
      this._xpPanel=null;this._xpExtraSection=null;this._xpNavStack=[];this._xpNotice='';
    }
  }
  this._xpLastActualCharging=actualCharging;
  if(actualCharging&&!this._xpChargingDismissed)this._tireOpen=false;
  if(this._xpPanel==='map'&&actualCharging===oldCharging&&
     oldMapGps===this.xpLive('device_tracker','location')?.id&&
     this.shadowRoot?.querySelector?.('[data-xp-map-host]')){
    // The map's viewport must not be destroyed by frequent HA sensor ticks.
    if(this._xpMapElement){
      const loc=this.xpLive('device_tracker','location');
      this._xpMapElement.hass=loc?this.xpMapDisplayHass(loc):hass;
      // Follow the vehicle when it moves while the Location modal stays open.
      const at=loc?.state?.attributes||{},key=at.latitude+','+at.longitude;
      if(loc&&this._xpMapCoords&&this._xpMapCoords!==key){this._xpMapNeedsCenter=true;this.xpCenterMapOnVehicle(this._xpMapElement,loc);}
      if(loc)this._xpMapCoords=key;
    }
    for(const [suffix,action] of [['honk_horn','honk_horn'],['flash_lights','flash_lights']]){
      const button=this.shadowRoot.querySelector('[data-xp-map-action="'+action+'"]');
      if(button)button.disabled=!this.xpLive('button',suffix)||!!this._xpMapPending?.has(suffix);
    }
    return;
  }
  // Home Assistant sends a new hass object on every state change in the house. Rebuilding
  // this large card each time is costly on phones and the Pi, so only redraw when one of the
  // vehicle's own entities or the language changed, or at least every 30 s for times shown.
  if(this._xpengRegistryLoaded&&this._xpengByKey&&!this.xpRelevantChanged(hass))return;
  this.render();
 }
 xpRelevantChanged(hass){
  const seen=this._xpSeen||{};
  const next={__lang:hass?.locale?.language||hass?.language,__now:seen.__now||0};
  let changed=next.__lang!==seen.__lang||Date.now()-next.__now>30000||!seen.__init;
  for(const id of Object.values(this._xpengByKey||{})){
   if(typeof id!=='string'||!id)continue;
   next[id]=hass?.states?.[id];
   if(next[id]!==seen[id])changed=true;
  }
  next.__init=true;
  if(changed)next.__now=Date.now();
  this._xpSeen=next;
  return changed;
 }
 get hass(){return this._hass;}
 getCardSize(){return 8;}
 getGridOptions(){return {columns:12,min_columns:12,rows:'auto'};}
 static getConfigElement(){return document.createElement('xpeng-vehicle-card-editor');}
 static getStubConfig(){return {type:'custom:xpeng-vehicle-card',prefix:'my_xpeng',model:'G6',year:'2026',trim:'core_plus_rwd',color:'graphite_gray',interior:'dark_gray'};}
 vehicles(){return Array.isArray(this._config.vehicles)&&this._config.vehicles.length?this._config.vehicles:[this._config];}
 vehicle(){return this.vehicles()[Math.min(this._vehicleIndex,this.vehicles().length-1)];}
 prefix(){return this.vehicle()?.prefix||this._config.prefix||'my_xpeng';}
 // Vehicle model, year, trim and both colours are MANUALLY selected in the card editor/YAML only.
 appearance(){return xpNormalizeAppearance({...this._config,...this.vehicle()});}
 model(){return this.appearance().model;}
 year(){return this.appearance().year;}
 paint(){return this.appearance().color;}
 data(key){
   const spec=XP_KEYS[key];if(!spec)return null;
   const override=xpSensorMappingMode(this._config,this.vehicle())==='manual'?(this.vehicle()?.entities?.[key]??this._config.entities?.[key]):null;
   const custom=override?xpParseEntityMapping(override):null;
   const ids=custom?[custom.id]:[
     ...(XP_UNIQUE_KEYS[key]||[]).map(([domain,suffix])=>this._xpengByKey?.[domain+'.'+suffix]).filter(Boolean),
     ...(XP_XPENGTK_KEYS[key]||[]).map(([domain,suffix])=>this._xpengByKey?.[domain+'.'+suffix]).filter(Boolean),
     ...this.xpPrefixes().flatMap(prefix=>[
       ...spec.slice(1).map(s=>spec[0]+'.'+prefix+'_'+s),
       ...(XP_XPENGTK_KEYS[key]||[]).map(([domain,suffix])=>domain+'.'+prefix+'_'+suffix)
     ])
   ];
   const id=ids.find(x=>this._hass?.states?.[x]&&!XP_INVALID.has(String(this._hass.states[x].state).trim().toLowerCase()))
     ||ids.find(x=>this._hass?.states?.[x])||ids[0];
   const entity=this._hass?.states?.[id];
   const attribute=custom?.attribute;
   const attrs=entity?.attributes;
   const raw=attribute
     ?(attrs&&Object.prototype.hasOwnProperty.call(attrs,attribute)?attrs[attribute]:null)
     :(entity?.state??null);
   const valid=raw!==null&&raw!==undefined&&!(typeof raw==='string'&&XP_INVALID.has(raw.trim().toLowerCase()));
   return {id,entity,attribute,value:valid?raw:null};
 }
 val(key){return this.data(key)?.value??null;}
 number(key){const v=this.val(key);return v===null||v===''||!Number.isFinite(Number(v))?null:Number(v);}
 bool(key){return xpBool(this.val(key));}
 num(key,unit='',dec=0){const v=this.number(key);return v===null?'—':xpNum(v,dec)+(unit?' '+unit:'');}
 // Display-only fallback for charging electrical metrics. Missing readings are
 // shown as 0.0 by request; this is not evidence of a measured zero.
 chargingElectrical(key,unit){const v=this.number(key);return (v===null?0:v).toFixed(1)+' '+unit;}
 artworkUrl(relative){
    const configuredBase=this._config.image_path;
    const base=(!configuredBase||configuredBase==='/hacsfiles/xpeng-vehicle-card/assets')?null:configuredBase.replace(/\/$/,'');
    return base?base+'/'+relative:xpPackagedUrl(relative);
  }
  assetSpec(){
    const bundled=relative=>this.artworkUrl(relative);
    const profileArt=key=>Array.isArray(this._config.vehicles)&&this._config.vehicles.length
      ?this.vehicle()?.[key]:this.vehicle()?.[key]||this._config[key];
    const chosen=this._view==='charging'?profileArt('charging_image'):profileArt('image');
    const a=this.appearance(),model=xpAssetModel(a.model),view=this._view==='charging'?'rear':'front';
    if(xpLocalArtworkPath(chosen)&&!this._failedArtwork.has(chosen))
      return {src:chosen,illustrative:false,studio:false,tier:'manual',view,view_status:'owner_supplied',
        description:'Owner-supplied artwork for '+a.model+' '+a.color};
    // Prefer separately packaged and verified three-view assets when present.
    // A view must never silently reuse a front render as a rear or overhead render.
    // Preserve the existing separately supplied charging artwork and geometry.
    // Owner-selected charging baseline for 2026 G6 is the graphite-gray,
    // rear-three-quarter charging.webp with its real cable already pictured.
    // A user-configured charging_image (above) may still override this choice.
    // The overview continues to respect the editor's selected exterior paint.
    const ownerCharging=a.model==='G6'&&String(a.year)==='2026'&&view==='rear'&&a.color!=='black_edition';
    const chargingAppearance=ownerCharging?{...a,color:'graphite_gray'}:a;
    const candidate=xpVehicleAssetPath(chargingAppearance,view==='rear'?'charging':'front');
    if(candidate&&XP_ARTWORK_INDEX.has(candidate)&&!this._failedArtwork.has(bundled(candidate))){
      const generated=XP_ILLUSTRATIVE_ARTWORK_INDEX.has(candidate);
      return {src:bundled(candidate),illustrative:generated,studio:false,tier:generated?'generated-preview':'exact-view',view,
        view_status:generated?'ai_generated_preview':'matching_view',description:(generated?'AI-generated illustration (not official photography): ':'Matched ')+a.model+' '+a.year+' '+a.color+' '+view};
    }
    return {src:this.placeholderArt(),illustrative:true,studio:false,tier:'silhouette',view,
      view_status:'image_pending',description:'Transparent model+paint preview pending for '+a.model+' '+a.color};
  }
  asset(){return this.assetSpec().src;}
  placeholderArt(){
    const a=this.appearance(),colour=XP_PAINTS.find(x=>x.id===a.color)?.hex||'#b6bdc2';
    const shape=xpModel(a.model)?.shape||'suv';
    const roof=shape==='mpv'?'M140 220L200 83H613L735 225':shape.includes('sedan')||shape==='fastback'?'M140 220L298 125H558L735 225':'M140 220L246 105H607L735 225';
    const label=xpEsc(a.model);
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 850 420">'+
      '<path d="'+roof+'L785 254L774 324H67L65 253Z" fill="'+colour+'" stroke="#9dbad4" stroke-width="4"/>'+
      '<circle cx="223" cy="325" r="61" fill="#08101e" stroke="#8297ad" stroke-width="11"/>'+
      '<circle cx="649" cy="325" r="61" fill="#08101e" stroke="#8297ad" stroke-width="11"/>'+
      '<text x="425" y="397" text-anchor="middle" fill="#c2d9f1" font-family="Arial" font-size="20">'+label+' • Preview artwork</text>'+
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  }
  lastUpdate(){
   const reading=this.val('last_update');
   const parsed=xpVehicleDataStatus(reading);
   if(parsed.timestamp===null)return reading===null?'Unavailable':String(reading);
   return new Date(parsed.timestamp).toLocaleString(this._hass?.locale?.language||undefined,{dateStyle:'medium',timeStyle:'short'});
 }
  tirePressureBar(key){
    const d=this.data(key),n=this.number(key);
    if(n===null||n<0)return null;
    const unit=String(d?.entity?.attributes?.unit_of_measurement||'kPa').trim().toLowerCase();
    let bar=null;
    if(unit==='kpa')bar=n/100;
    else if(unit==='bar')bar=n;
    else if(unit==='psi')bar=n*0.0689475729;
    else if(unit==='pa')bar=n/100000;
    return bar!==null&&bar>=0.5&&bar<=6?bar:null;
  }

 tirePressureUnit(){
  const raw=String(this.vehicle()?.tire_pressure_unit||this._config.tire_pressure_unit||'bar').toLowerCase();
  return ['bar','psi','kpa'].includes(raw)?raw:'bar';
 }
 tirePressureDisplay(key){
  const bar=this.tirePressureBar(key),unit=this.tirePressureUnit();
  if(bar===null)return {value:'—',unit};
  return {value:xpNum(unit==='psi'?bar*14.5037738:unit==='kpa'?bar*100:bar,unit==='bar'?2:0),unit};
 }
 tireSummary(){
  const values=['tire_fl','tire_fr','tire_rl','tire_rr'].map(k=>this.tirePressureBar(k));
  if(values.some(v=>v===null))return '—';
  const bar=values.reduce((a,b)=>a+b,0)/4,unit=this.tirePressureUnit();
  return xpNum(unit==='psi'?bar*14.5037738:unit==='kpa'?bar*100:bar,unit==='bar'?2:0)+' '+(unit==='kpa'?'kPa':unit==='psi'?'PSI':'bar');
 }
 locationText(){
  const d=this.data('location');const raw=d?.value;
  if(!raw)return 'Unavailable';
  if(raw==='not_home')return 'Away';
  return String(raw).replace(/_/g,' ');
 }
 remainingText(){
   const min=this.number('remaining');
   if(min===null||min<0)return '—';
   return Math.floor(min/60)+'h '+Math.round(min%60)+'m';
 }
 chargeStatus(){
  const v=xpChargingActive(this.val('charging')),plug=this.bool('plugged');
  if(v===true)return 'Charging now';
  if(plug===true)return 'Plugged in';
  if(v===false)return 'Not charging';
  return 'Charging unavailable';
 }
 title(){
  return `<div class="xp-title"><h1>XPENG <em>${xpEsc(this.model())}</em></h1><div class="xp-subtitle">${this._view==='charging'?xpEsc(this.chargeStatus()):this._tireOpen?'Tire pressure':'Vehicle status'}</div></div>`;
 }
 sceneBackdrop(){
    // The scenic background belongs to the DASHBOARD, not to a model image folder.
    // Identical pixel source and placement in both vehicle status and charging.
    // One real image layer, shared for charging and overview. No CSS mountain or sky illustration.
    // A manual dashboard-wide background never changes when vehicle/colour/charging changes.
    const source=this._config.background_image||XP_SCENE_BACKGROUND;
    return `<div class="xp-night-photo" aria-hidden="true"
      style="background-image:url(&quot;${xpEsc(source)}&quot;)"></div>`;
  }
 header(){
   const connection=this.data('connection'),status=xpConnText(connection?.value);
   const vehicleData=xpVehicleDataStatus(this.val('last_update'));
   const transport=connection?.id?.includes('mqtt_connected')?'MQTT':'Integration';
   const dataLabel=vehicleData.state==='recent'?'Recent':vehicleData.state==='old'?'Old':'Unknown';
   const stateClass=status==='Connection error'?'xp-error':status!=='Connected'?'xp-disconnected':
     vehicleData.state==='old'?'xp-stale':vehicleData.state==='unknown'?'xp-unknown':'xp-connected';
   const details='Connection: '+status+'; vehicle data: '+dataLabel;
   return `<header class="xp-header">
     <div class="xp-header-right"><div class="xp-meta-tools">
        ${this.xpUiEnabled()&&this._view!=='charging'?'<button type="button" class="xp-more-trigger" data-xp-more aria-label="More options" title="More options">'+xpIcon('settings',21)+'</button>':''}
       <button class="xp-wifi ${stateClass}" type="button" data-meta-toggle
         aria-label="${xpEsc(details)}. Show communication details" aria-expanded="${this._infoOpen?'true':'false'}"
         aria-controls="xp-last-update-details" title="${xpEsc(details)}">
         ${xpIcon('wifi',24)}</button>
       ${this._infoOpen?`<div id="xp-last-update-details" class="xp-meta-popover" role="region"
         aria-label="Vehicle connection and data freshness">
           <div class="xp-meta-field"><small>${xpEsc(transport)} connection</small><strong>${xpEsc(status)}</strong></div>
           <div class="xp-meta-field"><small>Vehicle data</small><strong class="xp-data-${vehicleData.state}">${xpEsc(dataLabel)}</strong></div>
           <div class="xp-meta-field"><small>Data age</small><strong>${xpEsc(vehicleData.age)}</strong></div>
           <div class="xp-meta-field"><small>Last vehicle update</small><strong>${xpEsc(this.lastUpdate())}</strong></div>
           <div class="xp-meta-hint">Connection status does not confirm fresh vehicle data. Parked vehicles may sleep.</div>
         </div>`:''}
     </div></div></header>`;
 }
 progress(){
   const soc=xpPercent(this.val('soc'));
   return `<div class="xp-progress" role="progressbar" aria-label="Battery state of charge" aria-valuemin="0" aria-valuemax="100" ${soc===null?'':'aria-valuenow="'+soc+'"'}>
      <div style="width:${soc??0}%"></div></div>`;
 }
 socHtml(){
  const v=this.number('soc');return v===null?'—':xpNum(v)+'<span class="xp-unit">%</span>';
 }
 xpBatteryGauge(){
   const raw=this.number('soc'),valid=raw!==null&&Number.isFinite(raw)&&raw>=0&&raw<=100;
   const percent=valid?Math.round(raw):null;
   const level=percent===null?'unknown':percent<=20?'low':percent<=50?'medium':'good';
   const charging=this.xpChargingActive();
   const decile=percent===null?null:Math.min(100,Math.max(10,Math.round(percent/10)*10));
   const glyph=percent===null?'mdi:battery-unknown':percent===0?'mdi:battery-outline':
     percent<=10?'mdi:battery-10':decile===100?'mdi:battery':
     'mdi:battery-'+decile;
   const chargingGlyph=charging&&percent!==null&&percent>0
     ?(decile===100?'mdi:battery-charging-100':'mdi:battery-charging-'+Math.max(10,Math.ceil(percent/10)*10)):glyph;
   return '<div class="xp-batt-glyph" role="img" data-xp-battery-icon data-level="'+level+
     '" data-xp-battery-percent="'+(percent??'unknown')+
     '" aria-label="'+(percent===null?'Battery level unavailable':'Battery '+percent+'%')+
     '"><ha-icon class="xp-mdi-icon xp-battery-level-icon" icon="'+chargingGlyph+
     '" style="--xp-icon-size:64px" aria-hidden="true"></ha-icon></div>';
 }

 interiorPreview(){
    const a=this.appearance(),finish=XP_INTERIORS.find(x=>x.id===a.interior)||XP_INTERIORS[0];
    const override=Array.isArray(this._config.vehicles)&&this._config.vehicles.length
      ?this.vehicle()?.interior_image:this.vehicle()?.interior_image||this._config.interior_image;
    const image=a.model==='G6'?this.artworkUrl('vehicles/g6/interior_'+a.interior+'.webp'):override;
    if(a.model==='G6'||xpLocalArtworkPath(image))
      return '<img class="xp-cabin-mini" src="'+xpEsc(image)+'" loading="lazy" alt="'+xpEsc(a.model+' '+finish.label+' interior')+'">';
    return '<p class="xp-cabin-mini" role="status">No interior image is available for this model.</p>';
 }
  carArt(){
    const a=this.appearance(),spec=this.assetSpec();
    const referenceCutout=a.model==='G6'&&a.color==='arctic_white'&&(spec.tier==='highest-trim-preview'||/\/xpeng-g6-2026-white-cutout\.(?:png|webp)$/.test(spec.src));
    return `<img class="xp-car ${referenceCutout?'xp-reference-cutout':''} ${spec.studio?'xp-studio-car':''}" data-car-art
      src="${xpEsc(spec.src)}"
      title="${xpEsc(spec.description)}" data-view-status="${xpEsc(spec.view_status)}"
      data-art-tier="${xpEsc(spec.tier)}"
      alt="${xpEsc('XPENG '+a.model+', '+a.color.replaceAll('_',' ')+(spec.illustrative?' (illustrative artwork)':''))}" loading="eager">
      `;
  }
 
  topCarArt(){
    const a=this.appearance(),photo=Array.isArray(this._config.vehicles)&&this._config.vehicles.length
      ?this.vehicle()?.top_image:this.vehicle()?.top_image||this._config.top_image;
    if(xpLocalArtworkPath(photo)&&!this._failedArtwork.has(photo))return `<img class="xp-top-cutout" data-top-art src="${xpEsc(photo)}" alt="${xpEsc('Top-down view of '+a.model)}" loading="eager">`;
    const candidate=xpVehicleAssetPath(a,'top');
    if(candidate&&XP_ARTWORK_INDEX.has(candidate)&&!this._failedArtwork.has(this.artworkUrl(candidate)))
      return `<img class="xp-top-cutout" data-top-art src="${xpEsc(this.artworkUrl(candidate))}" alt="${xpEsc((XP_ILLUSTRATIVE_ARTWORK_INDEX.has(candidate)?'AI-generated illustrative ':'')+'Top-down view of '+a.model)}" loading="eager">`;
    const paint=XP_PAINTS.find(p=>p.id===a.color)?.hex||'#f2f4f2';
    return `<svg class="xp-top-car" viewBox="0 0 300 600" role="img" aria-label="${xpEsc('Illustrative overhead view of '+a.model)}">
    <defs><linearGradient id="xp-top-body"><stop offset="0" stop-color="#647381"/><stop offset=".2" stop-color="${xpEsc(paint)}"/><stop offset=".8" stop-color="${xpEsc(paint)}"/><stop offset="1" stop-color="#546576"/></linearGradient>
    <linearGradient id="xp-top-window" x2="1" y2="1"><stop stop-color="#2e4b64"/><stop offset="1" stop-color="#0b1728"/></linearGradient></defs>
    <ellipse cx="150" cy="301" rx="119" ry="270" fill="#000" opacity=".35"/>
    <g fill="#111820" stroke="#8597a4" stroke-width="3">
      <rect x="17" y="135" width="45" height="111" rx="14"/><rect x="238" y="135" width="45" height="111" rx="14"/>
      <rect x="17" y="362" width="45" height="111" rx="14"/><rect x="238" y="362" width="45" height="111" rx="14"/></g>
    <path d="M109 33Q150 9 191 33L239 95Q255 145 255 200V451Q255 504 231 546Q150 573 69 546Q45 504 45 451V200Q45 145 61 95Z" fill="url(#xp-top-body)" stroke="#b1c7d5" stroke-width="3"/>
    <path d="M77 143Q150 104 223 143L228 199Q150 221 72 199Z" fill="url(#xp-top-window)" stroke="#abc0ca" stroke-width="3"/>
    <path d="M75 222Q150 211 225 222V406Q150 423 75 406Z" fill="url(#xp-top-window)" stroke="#abbac4" stroke-width="3"/>
    <path d="M80 434Q150 422 220 434L211 488Q150 497 89 488Z" fill="url(#xp-top-window)" stroke="#9cabb6" stroke-width="2"/>
    <path d="M73 60L106 46M194 46L227 60" stroke="#f3fcff" stroke-width="9" stroke-linecap="round"/>
    <path d="M70 537Q150 554 230 537" stroke="#fa4047" stroke-width="9" fill="none" stroke-linecap="round"/>
    </svg>`;
  }
  xpTireExtra(key){
    const a=this.data(key)?.entity?.attributes||{};
    const temperature=a.tire_temperature_c??a.temperature_celsius??a.temperature_c??null;
    const airLife=a.air_life_percent??a.air_life??null;
    const extra=[];
    if(temperature!==null&&String(temperature).trim()!==''&&Number.isFinite(Number(temperature))
       &&Number(temperature)>=-40&&Number(temperature)<=100){
      extra.push('<span class="xp-tire-temp" dir="ltr">'+xpEsc(xpNum(temperature,1))+' °C</span>');
    }
    if(airLife!==null&&String(airLife).trim()!==''&&Number.isFinite(Number(airLife))
       &&Number(airLife)>=0&&Number(airLife)<=100){
      extra.push('<span class="xp-tire-life" dir="ltr">Air life '+xpEsc(xpNum(airLife))+'%</span>');
    }
    return extra.length?'<div class="xp-tire-extras">'+extra.join('')+'</div>':'';
  }
  tireScreen(showBack=true){
    const a=this.appearance(),photo=Array.isArray(this._config.vehicles)&&this._config.vehicles.length
      ?this.vehicle()?.top_image:this.vehicle()?.top_image||this._config.top_image;
    const unit=this.tirePressureUnit();
    const wheel=(key,label)=>{const reading=this.tirePressureDisplay(key);
      return `<div class="xp-tire-reading" data-wheel="${key}" role="group" aria-label="${xpEsc(label)}">
        ${xpIcon('tire',20)}<div class="xp-tire-reading-body"><small>${xpEsc(label)}</small>
        <strong dir="ltr">${xpEsc(reading.value)} <span>${reading.value==='—'?'Unavailable':unit==='kpa'?'kPa':unit==='psi'?'PSI':'bar'}</span></strong>${this.xpTireExtra(key)}</div>
      </div>`;};
    return `<section class="xp-tire-screen" role="region" aria-label="Tire pressure from above">
       ${showBack?`<div class="xp-tire-actions"><button type="button" data-tire-toggle aria-label="Back to vehicle view" title="Back to vehicle view">${xpIcon('back',22)}</button></div>`:''}
       <div class="xp-tire-stage"><div class="xp-tire-center">${this.topCarArt()}<i class="xp-wheel-highlight xp-wheel-fl" aria-hidden="true"></i><i class="xp-wheel-highlight xp-wheel-fr" aria-hidden="true"></i><i class="xp-wheel-highlight xp-wheel-rl" aria-hidden="true"></i><i class="xp-wheel-highlight xp-wheel-rr" aria-hidden="true"></i></div>
         ${wheel('tire_fl',showBack?'Front left':'Front left')}${wheel('tire_fr',showBack?'Front right':'Front right')}
         ${wheel('tire_rl',showBack?'Rear left':'Rear left')}${wheel('tire_rr',showBack?'Rear right':'Rear right')}</div>
       ${!xpLocalArtworkPath(photo)?'<div class="xp-tire-disclaimer">Illustrative overhead view · exact model artwork pending</div>':''}
     </section>`;
  }
 overview(){
  // Home contains no location information overlay. The Map is accessible
  // through its dedicated dock button only, on both desktop and phone.
  return `${this.title()}${this.carArt()}
    <section class="xp-overview-stat" aria-label="Battery and estimated range">
     <div class="xp-batt-line">${this.xpBatteryGauge()}
       <div><div class="xp-stat-label">Battery</div><div class="xp-soc">${this.socHtml()}</div></div></div>
     ${this.progress()}<div class="xp-overview-range"><div class="xp-stat-label">Estimated range</div><div class="xp-range-num">${xpIcon('gauge',36)}<span>${xpEsc(this.num('range','km'))}</span></div></div>
    </section>
    ${!this.xpUiEnabled()?'<button type="button" class="xp-maintenance-home-button" data-xp-open="maintenance" aria-label="Open vehicle maintenance">'+xpIcon('maintenance',21)+'<span>Maintenance</span></button>':''}`;
 }
 charging(){
  return `${this.title()}
    <div class="xp-station xp-station-v3 xp-station-xpeng19" aria-hidden="true">
     <svg class="xp-xpeng-pedestal" viewBox="0 0 100 250" preserveAspectRatio="xMidYMid meet" role="presentation" data-xp-station-art="photo"><image href="${XP_STATION_PHOTO}" width="100" height="250" x="0" y="0" preserveAspectRatio="xMidYMid meet"/></svg>
     <span class="xp-station-display">${xpIcon('station',24)}</span><span class="xp-station-charge-light"></span><span class="xp-station-side-light"></span>
    </div>${this.carArt()}
    ${this.model()==='G6'&&this.xpChargingActive()&&this.xpRealisticCable()?
      '<svg class="xp-charge-cable xp-charge-cable-real" data-xp-cable="live" data-xp-cable-host aria-hidden="true"></svg>':
      this.model()==='G6'&&this.xpChargingActive()?
      '<svg class="xp-charge-cable xp-charge-cable-live xp-cable-desktop" data-xp-cable="desktop" aria-hidden="true" viewBox="0 0 1400 788" preserveAspectRatio="none"><path class="xp-charge-cable-halo" d="M1048 637 C1070 658 1100 678 1140 678 C1190 678 1233 643 1260 594 C1278 556 1282 510 1284 465"/><path class="xp-charge-cable-core" d="M1048 637 C1070 658 1100 678 1140 678 C1190 678 1233 643 1260 594 C1278 556 1282 510 1284 465"/></svg>'+
      '<svg class="xp-charge-cable xp-charge-cable-live xp-cable-mobile" data-xp-cable="mobile" aria-hidden="true" viewBox="0 0 390 780" preserveAspectRatio="none"><path class="xp-charge-cable-halo" d="M239 584 C250 598 264 611 282 611 C309 611 325 579 336 548 C341 528 342 506 343 487"/><path class="xp-charge-cable-core" d="M239 584 C250 598 264 611 282 611 C309 611 325 579 336 548 C341 528 342 506 343 487"/></svg>':''}
    <section class="xp-charge-card xp-charge-unified" aria-label="Charging information">
      <div class="xp-charge-heading">${xpIcon('bolt',22)}<span>${xpEsc(this.chargeStatus())}</span></div>
      ${this.progress()}
      <div class="xp-charge-main">
        <div class="xp-charge-soc-block"><div class="xp-soc" aria-label="Battery percentage">${this.socHtml()}</div><small class="xp-charge-soc-label">Battery</small></div>
        <div class="xp-charge-divider" aria-hidden="true"></div>
        <div class="xp-charge-range"><div class="xp-stat-label">Estimated range</div>
          <b>${xpIcon('gauge',18)}${xpEsc(this.num('range','km'))}</b></div>
      </div>
      <div class="xp-charge-meta" role="group" aria-label="Charging measurements">
        <div class="xp-charge-stat xp-charge-electrical" data-xp-metric-group="electrical"><div class="xp-charge-stat-top">${xpIcon('bolt',16)}<small>Charging power</small></div><b class="xp-charge-stat-value">${xpEsc(this.num('power','kW',1))}</b></div>
        <div class="xp-charge-stat xp-charge-electrical" data-xp-metric-group="electrical"><div class="xp-charge-stat-top">${xpIcon('ampere',16)}<small>Current</small></div><b class="xp-charge-stat-value">${xpEsc(this.chargingElectrical('current','A'))}</b></div>
        <div class="xp-charge-stat xp-charge-electrical" data-xp-metric-group="electrical"><div class="xp-charge-stat-top">${xpIcon('voltage',16)}<small>Voltage</small></div><b class="xp-charge-stat-value">${xpEsc(this.chargingElectrical('voltage','V'))}</b></div>
        <div class="xp-charge-stat xp-charge-session" data-xp-metric-group="session"><div class="xp-charge-stat-top">${xpIcon('clock',16)}<small>Time remaining</small></div><b class="xp-charge-stat-value">${xpEsc(this.remainingText())}</b></div>
        <div class="xp-charge-stat xp-charge-session" data-xp-metric-group="session"><div class="xp-charge-stat-top">${xpIcon('battery',16)}<small>Charge limit</small></div><b class="xp-charge-stat-value">${xpEsc(this.num('target','%'))}</b></div>
      </div>
      ${this.xpUiEnabled()&&!this._xpPanel?'<nav class="xp-charge-panel-actions" aria-label="Charging controls" dir="ltr">'+
       '<button type="button" class="xp-charge-action" data-xp-open="charge_controls"><span class="xp-charge-action-core"><span class="xp-charge-action-ring">'+xpIcon('battery',22)+'</span><span class="xp-charge-action-label">Charge limit</span></span></button>'+
       '<button type="button" class="xp-charge-action" data-xp-open="charge_schedule"><span class="xp-charge-action-core"><span class="xp-charge-action-ring">'+xpIcon('clock',22)+'</span><span class="xp-charge-action-label">Schedule</span></span></button>'+
       '<button type="button" class="xp-charge-action" data-xp-command="stop_charge" '+(this.xpLive('button','stop_charge')?'':'disabled title="Stop charging command unavailable"')+'><span class="xp-charge-action-core"><span class="xp-charge-action-ring">'+xpIcon('power',22)+'</span><span class="xp-charge-action-label">Stop charging</span></span></button>'+
       '</nav>':''}
    </section>`;
 }
 // Update matching nodes in place instead of replacing the entire shadow tree
 // on every Home Assistant state tick. This preserves active iPhone touches,
 // native map tiles, focus, and the modal's scroll container.
 xpReconcileChildren(current,next){
   let existing=current.firstChild;
   for(let fresh=next.firstChild;fresh;fresh=fresh.nextSibling){
     if(!existing){current.appendChild(fresh.cloneNode(true));continue;}
     if(existing.nodeType!==fresh.nodeType||existing.nodeName!==fresh.nodeName){
       const replacement=fresh.cloneNode(true);
       current.replaceChild(replacement,existing);
       existing=replacement.nextSibling;
       continue;
     }
     const after=existing.nextSibling;
     if(existing.nodeType===3){
       if(existing.nodeValue!==fresh.nodeValue)existing.nodeValue=fresh.nodeValue;
     }else if(existing.nodeType===1){
       const oldAttrs=[...existing.attributes];
       for(const attr of oldAttrs)if(!fresh.hasAttribute(attr.name))existing.removeAttribute(attr.name);
       for(const attr of fresh.attributes){
         if(existing.getAttribute(attr.name)!==attr.value)existing.setAttribute(attr.name,attr.value);
       }
       // Only the real map owns this slot after the first mount. Its internals
       // must never be reconciled against the "loading" placeholder.
       const mountedMap=existing.hasAttribute('data-xp-map-host')&&
         this._xpPanel==='map'&&this._xpMapElement&&
         existing.contains(this._xpMapElement);
       const cableHost=existing.hasAttribute('data-xp-cable-host');
       if(!mountedMap&&!cableHost)this.xpReconcileChildren(existing,fresh);
     }
     existing=after;
   }
   while(existing){const following=existing.nextSibling;current.removeChild(existing);existing=following;}
 }
 render(){
  if(!this.shadowRoot)return;
  this.toggleAttribute('data-expanded',this._expanded);
  // The charging entity is the single source of truth for choosing the screen.
  // Only an explicit 'on' shows Charging. 'off', unknown and unavailable show Overview.
  const actualCharging=this.xpChargingActive();
  const isCharging=actualCharging&&!this._xpChargingDismissed;
  this._view=isCharging?'charging':'overview';
  if(isCharging)this._tireOpen=false;
  const onHome=!isCharging&&!this._tireOpen&&!this._xpPanel;
  const homeSurface=!isCharging&&!this._tireOpen&&this.xpUiEnabled();
  const onChargeHome=isCharging&&!this._xpPanel;
  const chargeLayout=isCharging&&this.xpUiEnabled();
  const showDock=this.xpUiEnabled()&&(onHome||onChargeHome);
  const oldModal=this.shadowRoot.querySelector?.('.xp-ux-modal');
  const oldPanel=oldModal?.className||'';
  const oldScroll=oldModal?.scrollTop||0;
  const oldDiagnostics=oldModal?.querySelector?.('.xp-diagnostics-scroll')?.scrollTop||0;
  const html=xpLocalizeMarkup(`<style>${XP_CSS}</style><ha-card><div class="xp-scene ${isCharging?'xp-charge':this._tireOpen?'xp-overview xp-tire-mode':'xp-overview'} ${this.xpUiEnabled()?'xp-has-controls':''} ${homeSurface?'xp-home-navigation':''} ${chargeLayout?'xp-charge-navigation':''} ${xpIsEnglish(this._hass)?'xp-locale-en':''} ${this.paint()==='black_edition'?'xp-black-edition':''}">
   ${this.sceneBackdrop()}${this.header()}${isCharging?this.charging():this._tireOpen?this.title()+this.tireScreen():this.overview()}${showDock?this.xpDock():""}${this.xpModal()}
   
   </div></ha-card>`,this._hass);
  if(typeof document!=='undefined'&&typeof document.createElement==='function'&&
     this.shadowRoot.childNodes?.length){
    const template=document.createElement('template');
    template.innerHTML=html;
    this.xpReconcileChildren(this.shadowRoot,template.content);
  }else this.shadowRoot.innerHTML=html;
  const newModal=this.shadowRoot.querySelector?.('.xp-ux-modal');
  if(newModal&&oldPanel===newModal.className){
    newModal.scrollTop=oldScroll;
    const diagnostics=newModal.querySelector('.xp-diagnostics-scroll');
    if(diagnostics)diagnostics.scrollTop=oldDiagnostics;
  }
  if(this._xpFitResizeObserver){
   const haCard=this.shadowRoot?.querySelector?.('ha-card');
   if(haCard&&haCard!==this._xpObservedCard){
    this._xpFitResizeObserver.disconnect();this._xpFitResizeObserver.observe(haCard);this._xpObservedCard=haCard;
   }
  }
  this.xpFitModalContent();
  this.xpLayoutCable();
  if(this._xpPanel==='map')this.xpMountMap();
 }
}
const XP_SENSOR_FIELD_META = Object.freeze({
 model:['Vehicle','Vehicle model'],name:['Vehicle','Vehicle name'],powertrain:['Vehicle','Powertrain'],
 connection:['Vehicle','Integration connection'],
 soc:['Battery','Battery level (%)'],health:['Battery','Battery health (%)'],
 battery_voltage:['Battery','High-voltage battery voltage'],battery_current:['Battery','High-voltage battery current'],
 battery_12v:['Battery','12 V battery voltage'],
 range:['Range','Estimated range (km)'],fuel:['Range','Fuel level (%)'],
 fuel_range:['Range','Fuel-powered range (km)'],combined:['Range','Combined range (km)'],
 charging:['Charging','Charging state'],plugged:['Charging','Cable connected'],
 target:['Charging','Charging limit (%)'],power:['Charging','Charging power (kW)'],
 energy:['Charging','Session energy (kWh)'],remaining:['Charging','Time remaining (minutes)'],
 current:['Charging','Charging current (A)'],current_limit:['Charging','AC current limit (A)'],voltage:['Charging','Charging voltage (V)'],
 odometer:['Vehicle status','Odometer (km)'],speed:['Vehicle status','Vehicle speed (km/h)'],
 locked:['Vehicle status','Locked'],door_fl:['Vehicle status','Front-left door'],
 door_fr:['Vehicle status','Front-right door'],door_rl:['Vehicle status','Rear-left door'],
 door_rr:['Vehicle status','Rear-right door'],trunk:['Vehicle status','Trunk'],hood:['Vehicle status','Hood'],
 location:['Vehicle status','Vehicle location'],last_update:['Vehicle status','Last vehicle update'],
 climate:['Climate','Climate active'],cabin:['Climate','Cabin temperature (°C)'],
 outside:['Climate','Outside temperature (°C)'],fan_speed:['Climate','Fan speed (read-only level)'],
 tire_fl:['Tires','Front-left tire pressure'],tire_fr:['Tires','Front-right tire pressure'],
 tire_rl:['Tires','Rear-left tire pressure'],tire_rr:['Tires','Rear-right tire pressure']
});
// Keep manual mapping in lockstep with every telemetry key the dashboard reads.
const XP_MAPPABLE_FIELDS = Object.freeze(Object.keys(XP_KEYS).map(key=>{
 const [group,label]=XP_SENSOR_FIELD_META[key]||['Other',key.replaceAll('_',' ')];
 return Object.freeze({key,group,label});
}));
class XpengVehicleCardEditor extends HTMLElement{
 constructor(){
  super();this.attachShadow({mode:'open'});
  this._cfg=xpNormalizeAppearance({prefix:'my_xpeng',year:'2026',model:'G6',trim:'core_plus_rwd',color:'graphite_gray',interior:'dark_gray'});this._hass=null;this._entitySignature='';
  this.shadowRoot.addEventListener('change',e=>{
   const el=e.target.closest('[data-key],[data-entity]');if(!el)return;
   if(el.hasAttribute('data-entity'))el.setCustomValidity('');
   if(el.hasAttribute('data-entity')){
     if(xpSensorMappingMode(this._cfg)!=='manual')return;
     const field=el.dataset.entity,raw=String(el.value||'').trim();
     if(!XP_MAPPABLE_FIELDS.some(x=>x.key===field))return;
     if(raw&&!xpParseEntityMapping(raw)){
       el.setCustomValidity('Enter a valid Home Assistant entity ID');el.reportValidity();return;
     }
     const mapping={...(this._cfg.entities||{})};
     if(raw)mapping[field]=raw;else delete mapping[field];
     this._cfg={...this._cfg,entities:mapping};
     this.render();
     this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:this._cfg},bubbles:true,composed:true}));
     return;
   }
   const key=el.dataset.key;
    let cfg={...this._cfg,[key==='year_group'?'year':key]:el.value};
    // Model, generation, exact model-year and colour select image; trim stays display-only.
    if(['model','year_group','year','color'].includes(key)){delete cfg.image;delete cfg.charging_image;delete cfg.top_image;}
    if(['model','interior'].includes(key))delete cfg.interior_image;
    if(cfg.prefix&&!/^[a-z0-9_]+$/.test(cfg.prefix))return;
    if(key==='model')cfg.year=xpYearGroupChoices(cfg.model)[0]?.id||cfg.year;
    if(key==='year_group'&&xpYearNeedsSpecificChoice(cfg.model,cfg.year)){
      const group=xpYearGroupFor(cfg.model,cfg.year);
      cfg.year=String(group.years[group.years.length-1]);
    }
    if(['model','year_group','year'].includes(key)){
      cfg.trim=xpAllowedTrims(cfg.model,cfg.year)[0]?.id||cfg.trim;
      cfg.color=xpAllowedPaints(cfg.model,cfg.year)[0]?.id||cfg.color;
      cfg.interior=xpAllowedInteriors(cfg.model,cfg.year)[0]?.id||cfg.interior;
    }
    this._cfg=xpNormalizeAppearance(cfg);this.render();
   this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:this._cfg},bubbles:true,composed:true}));
  });
 }
 setConfig(cfg){this._cfg=xpNormalizeAppearance({...cfg});this.render();}
 set hass(value){
   this._hass=value;
   const signature=String(value?.locale?.language||value?.language||'he')+'|'+Object.keys(value?.states||{}).sort().join('|');
   if(signature!==this._entitySignature){this._entitySignature=signature;this.render();}
 }
 get hass(){return this._hass;}
 render(){
  const v=xpNormalizeAppearance(this._cfg);
  const select=(key,label,values,selected=v[key])=>`<label>${xpEsc(label)}<select data-key="${key}">${values.map(x=>`<option value="${xpEsc(x.id)}" ${selected===x.id?'selected':''}>${xpEsc(x.label)}</option>`).join('')}</select></label>`;
  const prefix=v.prefix||'my_xpeng';
  const mappingMode=xpSensorMappingMode(v);
  const states=this._hass?.states||{};
  const dataList=Object.keys(states).filter(id=>xpParseEntityMapping(id)).sort().map(id=>'<option value="'+xpEsc(id)+'"></option>').join('');
  const mappingRows=XP_MAPPABLE_FIELDS.reduce((groups,field)=>{
   const spec=XP_KEYS[field.key];
   const auto=spec[0]+'.'+prefix+'_'+spec[1];
   const row='<label class="xp-map-row"><span>'+xpEsc(field.label)+'</span><input data-entity="'+xpEsc(field.key)+'" list="xp-entity-choices" autocomplete="off" value="'+xpEsc(v.entities?.[field.key]||'')+'" placeholder="Auto: '+xpEsc(auto)+'" title="Leave blank for automatic mapping. Supports entity_id or entity_id|attribute_name"></label>';
   (groups[field.group]||(groups[field.group]=[])).push(row);
   return groups;
  },{});
  const mappingGroups=Object.entries(mappingRows).map(([group,rows],index)=>
   '<details class="xp-map-group" '+(index===0?'open':'')+'><summary>'+xpEsc(group)+' · '+rows.length+'</summary><div class="xp-map-group-fields">'+rows.join('')+'</div></details>'
  ).join('');
  this.shadowRoot.innerHTML=xpLocalizeMarkup(`<style>section{display:grid;gap:13px;padding:14px;font:inherit}label{display:grid;gap:5px;font-size:13px}input,select{border:1px solid #8b959e;border-radius:7px;padding:10px;background:var(--card-background-color,#fff);color:var(--primary-text-color,#111)}p{font-size:12px;opacity:.8;line-height:1.5}
   h3{margin:8px 0 0;font-size:15px}
   details{border:1px solid var(--divider-color,#7d879a77);border-radius:9px;padding:11px}
   summary{cursor:pointer;font-weight:600}
   .xp-map-fields{display:grid;gap:9px;margin-top:12px}
   .xp-map-group{padding:9px;border:1px solid var(--divider-color,#7d879a77);border-radius:8px}
   .xp-map-group-fields{display:grid;gap:9px;margin-top:10px}
   .xp-map-row{display:grid;grid-template-columns:minmax(105px,1fr) minmax(145px,2fr);gap:9px;align-items:center}
   .xp-map-row input{font-size:12px}
   @media(max-width:460px){.xp-map-row{grid-template-columns:1fr}}
   </style><section>
    <h3>Vehicle appearance</h3>
     ${select('model','Model',xpAllowedModels().map(m=>({id:m.id,label:m.name})))}
     ${select('year_group','Generation / facelift',xpYearGroupChoices(v.model),xpYearGroupFor(v.model,v.year)?.id)}
      ${xpYearNeedsSpecificChoice(v.model,v.year)?select('year','Model year · paint availability',xpYearsWithinGroup(v.model,v.year),xpYearsWithinGroup(v.model,v.year).some(y=>y.id===v.year)?v.year:xpYearsWithinGroup(v.model,v.year)[0]?.id):''}
     ${select('trim','Trim · display only',xpAllowedTrims(v.model,v.year))}
     ${select('color','Exterior paint',xpAllowedPaints(v.model,v.year))}
     ${select('interior','Interior finish · Vehicle interior color',xpAllowedInteriors(v.model,v.year))}
     ${select('tire_pressure_unit','Tire pressure unit',[{id:'bar',label:'bar'},{id:'psi',label:'PSI'},{id:'kpa',label:'kPa'}],v.tire_pressure_unit||'bar')}
     ${select('show_controls','Control buttons', [{id:'true',label:'Visible · seven main actions'},{id:'false',label:'Hidden · original status-only view'}],String(v.show_controls===undefined?v.model==='G6':v.show_controls===true||v.show_controls==='true'))}
     ${select('enable_access_controls','Access actions (unlock / windows)',[{id:'false',label:'Off (safe default)'},{id:'true',label:'On (requires Xpengtk Access permission)'}],String(v.enable_access_controls===true||v.enable_access_controls==='true'))}
     <p>Years sharing the same exterior/facelift are grouped. Select a specific year only when paint availability differs. Trim labels never change vehicle pictures.</p>
    <h3>Sensor mapping</h3>
     <label>Mapping mode<select data-key="sensor_mapping_mode">
       <option value="auto" ${mappingMode==='auto'?'selected':''}>Automatic · XPENG integration</option>
       <option value="manual" ${mappingMode==='manual'?'selected':''}>Manual · choose sensors</option>
     </select></label>
     ${mappingMode==='manual'? `<div class="xp-map-fields" data-mappings>
       <p>Map all ${XP_MAPPABLE_FIELDS.length} dashboard telemetry fields. Leave a field blank to use automatic XPENG mapping. Entity attributes are supported as entity_id|attribute_name.</p>
       ${mappingGroups}
       <datalist id="xp-entity-choices">${dataList}</datalist>
     </div>`:`<p data-auto-mapping>Vehicle sensors are matched automatically using the XPENG integration. Choose Manual to show and assign individual sensor entities.</p>`}
     <p>Vehicle status and automatic Charging remain the two principal scenes. Optional in-card overlays show climate and seat controls and use native Home Assistant services. The cabin illustration reflects the selected interior colour.</p>
  </section>`,this._hass);
 }
}
if(!customElements.get('xpeng-vehicle-card'))customElements.define('xpeng-vehicle-card',XpengVehicleCard);
if(!customElements.get('xpeng-vehicle-card-editor'))customElements.define('xpeng-vehicle-card-editor',XpengVehicleCardEditor);
window.customCards=window.customCards||[];
if(!window.customCards.some(c=>c.type==='xpeng-vehicle-card'))window.customCards.push({type:'xpeng-vehicle-card',name:'XPENG Dashboard',description:'Two-screen vehicle status and charging dashboard (read-only)'});
