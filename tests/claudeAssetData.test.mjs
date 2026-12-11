import test from 'node:test';
import assert from 'node:assert/strict';
import {parseClaudeAssetData} from '../tools/claude_asset_data.mjs';
test('Claude asset data accepts a fenced JSON object with trailing explanation, not executable prose',()=>{
 const data={models:[{id:'books'}]};assert.deepEqual(parseClaudeAssetData({result:JSON.stringify(data)}),data);
 assert.deepEqual(parseClaudeAssetData({result:'```json\n'+JSON.stringify(data)+'\n```\n形状の説明です。'}),data);
 for(const response of [{is_error:true,result:JSON.stringify(data)},{result:'process.exit()'},{result:'```js\nthrow Error()\n```'},{result:'{}'}])assert.throws(()=>parseClaudeAssetData(response));
});
