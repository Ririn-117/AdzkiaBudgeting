import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chartScale,barPercent,compactChartMoney,chartNumber} from '../../src/components/reports/chartLayout.js';
const scaleFor=(...values)=>chartScale([{values}]);
test('monetary axis uses one unit and ascending magnitude covers actual peak',()=>{
  const scale=scaleFor(220999989,95000000,8999983);assert.equal(scale.unit,'juta');assert.ok(scale.max>=220999989);assert.equal(scale.ticks.length,5);assert.equal(new Set(scale.ticks.map(t=>t.label)).size,5);assert.equal(scale.ticks.at(-1).value,0);
});
test('large historical allocations keep consistent tick units',()=>{const scale=scaleFor(603760000000,0);assert.equal(scale.unit,'miliar');assert.ok(scale.max>=603760000000);assert.ok(scale.ticks.every(t=>!t.label.includes('Rp')));});
test('zero values have no phantom bar and empty graph has finite scale',()=>{const scale=chartScale([]);assert.ok(scale.max>0);assert.equal(barPercent(0,scale.max),0);assert.equal(barPercent(1,0),0);});
test('actual positive nominal keeps proportional bar height',()=>{assert.equal(barPercent(25,100),25);assert.equal(barPercent(150,100),100);assert.equal(barPercent('50',100),50);});
test('invalid values do not generate invalid CSS dimensions',()=>{for(const v of [-1,NaN,Infinity,undefined,'abc']){assert.equal(chartNumber(v),0);assert.equal(barPercent(v,100),0);}});
test('compact labels and exact tooltips can coexist without changing amount',()=>{assert.equal(compactChartMoney(10000000),'10 Jt');assert.equal(compactChartMoney(9500000000),'9,5 M');assert.equal(compactChartMoney(0),'0');});
