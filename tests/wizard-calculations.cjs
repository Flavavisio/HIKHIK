// Run with: node tests/wizard-calculations.cjs (no dependencies or network).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const context = vm.createContext({
  console, window: {}, document: { addEventListener() {}, getElementById() { return null; } },
  localStorage: { getItem() { return null; } },
});
for (const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
  if (match[1].trim()) vm.runInContext(match[1], context);
}
const {Wizard, Guide, Products} = vm.runInContext('({Wizard, Guide, Products})', context);
Wizard.renderStep = () => {};
vm.runInContext('Toast.error = message => { globalThis.lastError = message; }', context);
function reset(wifi, monitors, floors = 5) {
  Wizard.state = {step:8, hasWifi:wifi, totalMonitors:monitors, fractions:monitors, floors,
    selectedMonitor:Products.getByRef(wifi?'DS-KH7100EY-WE2':'DS-KH7100EY-E2'),
    selectedModulos:[], selectedAcessorios:[], patamarQty:null};
  Wizard.computeAutoItems();
}
const qty = ref => Wizard.state.autoItems.find(p => p.ref === ref)?.qty || 0;
for (const [monitors, groups] of [[1,1],[22,1],[23,2],[44,2],[45,3],[66,3],[67,4],[88,4],[89,5],[500,23]]) {
  reset(true, monitors);
  assert.equal(qty('DS-KAW150-4N'), groups, `${monitors} Wi-Fi: sources`);
  assert.equal(qty('DS-KAD7060EY'), 1);
  assert.equal(qty('DS-KAD7060EY-S'), groups-1, `${monitors} Wi-Fi: expansion distributors`);
  assert.equal(qty('DS-KAD7061EY'), Math.ceil(monitors/4), 'one patamar per four monitors, rounded up');
  assert(Wizard.validateStep());
}
reset(false,66);
assert.equal(qty('DS-KAW150-4N'),1);
assert.equal(qty('DS-KAD7060EY'),1);
assert.equal(qty('DS-KAD7060EY-S'),0);
assert(Wizard.validateStep());
for(const [monitors,groups] of [[67,2],[71,2],[132,2],[133,3],[500,8]]){
  reset(false,monitors);
  assert(Wizard.validateStep(),`${monitors} wired monitors remain selectable`);
  assert.equal(qty('DS-KAW150-4N'),groups);
  assert.equal(qty('DS-KAD7060EY-S'),groups-1);
}
Wizard.selectMonitor('DS-KH7100EY-WE2');
assert.equal(Wizard.state.hasWifi,true);
assert.equal(qty('DS-KAW150-4N'),23);
Wizard.selectMonitor('DS-KH7100EY-E2');
assert.equal(Wizard.state.hasWifi,false);
assert.equal(qty('DS-KAW150-4N'),8);
reset(true,45);
Wizard.setPatamarQty(9);
Wizard.computeAutoItems();
assert.equal(qty('DS-KAD7061EY'),9,'manual quantity survives recalculation');
Wizard.setPatamarQty(0);
assert.equal(qty('DS-KAD7061EY'),9,'invalid quantities are rejected');
const items=Wizard.buildFinalItems();
assert.equal(items.find(p=>p.ref==='DS-KAW150-4N').qty,3);
assert.equal(items.find(p=>p.ref==='DS-KAD7061EY').qty,9);
assert.equal(items[0].guidedConfiguration.building.floors,5);
assert.equal(items[0].guidedConfiguration.patamarQty,9);
for(const item of items)assert.equal(item.subtotal,item.qty*item.unitPrice);
Guide.setBuilding('floors',7);
Wizard.computeAutoItems();
assert.equal(qty('DS-KAD7061EY'),9,'floor changes preserve manual quantities');
Wizard.setPatamarQty(10);Wizard.setPatamarQty(null);
assert.equal(qty('DS-KAD7061EY'),12);
Wizard.state.monitorsPerFraction=false;
assert.equal(Guide.sequence()[0],11);
assert(!Guide.sequence().includes(4),'no standalone Wi-Fi step');
assert(!Guide.sequence().includes(3),'no total step without extra monitors');
Wizard.state.monitorsPerFraction=true;
assert(Guide.sequence().includes(3));
assert(Guide.sequence().indexOf(8)<Guide.sequence().indexOf(7),'model selection precedes automatic bill');
// Final edits must survive rebuilding, monitor-driven sizing, and PDF/save item generation.
reset(false,71);
const ref='DS-KH7100EY-E2';
Wizard.changeFinalQty(ref,1);
assert.equal(Wizard.finalMonitorCount(),72);
assert.equal(Wizard.buildFinalItems().find(p=>p.ref===ref).qty,72);
Wizard.setFinalQty(ref,133);
assert.equal(Wizard.buildFinalItems().find(p=>p.ref==='DS-KAW150-4N').qty,3);
Wizard.setFinalQty('DS-KAW150-4N',5);
Wizard.setFinalQty(ref,71);
assert.equal(Wizard.buildFinalItems().find(p=>p.ref==='DS-KAW150-4N').qty,5,'manual source count persists after monitor changes');
Wizard.setFinalQty('DS-KAD7061EY',0);
assert(!Wizard.buildFinalItems().some(p=>p.ref==='DS-KAD7061EY'),'removed automatic product stays removed');
Wizard.setFinalQty('DS-KAW150-4N',0);
assert(!Wizard.buildFinalItems().some(p=>p.ref==='DS-KAW150-4N'));
Wizard.restoreFinalProduct('DS-KAW150-4N');
assert.equal(Wizard.buildFinalItems().find(p=>p.ref==='DS-KAW150-4N').qty,2);
Wizard.setFinalQty(ref,-1);
assert.equal(Wizard.finalMonitorCount(),71,'negative edits are rejected');
const edited=Wizard.buildFinalItems();
assert.equal(edited[0].guidedConfiguration.finalQuantities['DS-KAD7061EY'],0);
for(const item of edited)assert.equal(item.subtotal,item.qty*item.unitPrice);
Wizard.resetFinalQuantities();
assert.equal(Wizard.buildFinalItems().find(p=>p.ref==='DS-KAD7061EY').qty,18);
console.log('PASS: Wi-Fi/wired capacity boundaries, 71 wired monitors, editable bill, persistent removals, automatic sizing, overrides, totals, metadata and navigation');

for (const monitors of [1,4,5,8,9,66,68,69,70,71,72,73,500]) {
 for(const wifi of [false,true]) {
  reset(wifi,monitors,99);
  assert.equal(qty('DS-KAD7061EY'),Math.ceil(monitors/4));
  assert.equal(Wizard.buildFinalItems().find(p=>p.ref==='DS-KAD7061EY').qty,Math.ceil(monitors/4));
 }
}
reset(false,71);
Wizard.setFinalQty('DS-KH7100EY-E2',73);
assert.equal(Wizard.buildFinalItems().find(p=>p.ref==='DS-KAD7061EY').qty,19,'final monitor edits resize patamar');
assert(!html.includes('1 por piso'));
assert(!html.includes('1 distribuidor por piso'));
console.log('PASS: patamar boundaries 1/4/5/71/72/73, both monitor types, floors independent, reset and final edits');

reset(true,7);
Object.assign(Wizard.state,{step:6,finish:'aluminum',selectedPlaca:Products.getByRef('DS-KD7003EY-IME2/Aluminum')});
const chosenRefs=()=>Wizard.state.selectedModulos.map(p=>p.ref);
Guide.set('mode','buttons');
assert.deepEqual([...chosenRefs()],['DS-KD-K12']);
Guide.plateButtons(1);
assert.deepEqual([...chosenRefs()],['DS-KD-KK']);
Guide.set('access','both');
assert.deepEqual([...chosenRefs()],['DS-KD-KK','DS-KD-KP','DS-KD-M']);
Guide.set('reader','DS-KD-E');
assert.deepEqual([...chosenRefs()],['DS-KD-KK','DS-KD-KP','DS-KD-E']);
Guide.set('mode','directory');
Guide.set('digital','DS-KD-TDE');
assert.deepEqual([...chosenRefs()],['DS-KD-TDE']);
Guide.set('mode','buttons');
assert.deepEqual([...chosenRefs()],['DS-KD-KK','DS-KD-KP','DS-KD-E']);
const relay=Products.getByRef('DS-KA-RL1E2');
Wizard.changeAcessorioQty(relay.ref,relay.id,1);
assert.equal(Wizard.buildFinalItems().filter(i=>i.ref===relay.ref).length,1);
console.log('PASS: 7 apartments, physical buttons, PIN, MF/EM, directory, relay');
