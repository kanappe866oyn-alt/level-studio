// Accept data in a JSON code block without evaluating accompanying prose/code.
export function parseClaudeAssetData(response){
 if(response?.is_error||typeof response?.result!=='string')throw Error('No successful Claude asset response');
 const text=response.result.trim(),block=text.match(/```(?:json)?\s*([\s\S]*?)```/);
 const data=JSON.parse(block?block[1]:text);
 if(!data||!Array.isArray(data.models))throw Error('Missing model data');
 return data;
}
