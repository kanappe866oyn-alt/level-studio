// (2026-12-09, docs chapter 67) A person's own models travel in the stage as data: URLs (diorama/userModels.js,
// diorama/modelShelf.js). One model drawn for 105 trees is one string in memory, but a saved file or an automatic draft
// would write it 105 times (a 0.6 MB tree: 60 MB). So a saved stage keeps each model once, in `model_data`, and the
// pieces name it ('model-data:0'); opening the file puts the models back in the pieces.
const REF = 'model-data:';

// objects -> { objects, modelData } (modelData is left out when the stage has no own model)
export function packModelData(objects) {
  const table = [], index = new Map();
  const ref = url => { if (!index.has(url)) { index.set(url, table.length); table.push(url); } return `${REF}${index.get(url)}`; };
  const out = (objects || []).map(o => {
    const models = o?.diorama?.models;
    if (!models?.some(m => /^data:/.test(m.path || ''))) return o;
    return { ...o, diorama: { ...o.diorama, models: models.map(m => (/^data:/.test(m.path || '') ? { ...m, path: ref(m.path) } : m)) } };
  });
  return table.length ? { objects: out, modelData: table } : { objects, modelData: undefined };
}

// the models put back; a piece naming a model the file does not have keeps the name (drawn as its stand-in box)
export function unpackModelData(objects, modelData) {
  if (!Array.isArray(modelData) || !modelData.length) return objects;
  return (objects || []).map(o => {
    const models = o?.diorama?.models;
    if (!models?.some(m => String(m.path || '').startsWith(REF))) return o;
    return { ...o, diorama: { ...o.diorama, models: models.map(m => { const i = String(m.path || '').startsWith(REF) ? Number(m.path.slice(REF.length)) : -1; return typeof modelData[i] === 'string' && /^data:/.test(modelData[i]) ? { ...m, path: modelData[i] } : m; }) } };
  });
}

// a whole project (as saved to a file or a draft) with its models kept once
export function packProject(project) {
  const { objects, modelData } = packModelData(project.objects);
  if (!modelData) return project;
  return { ...project, objects, model_data: modelData };
}
export function unpackProject(project) {
  if (!project?.model_data) return project;
  const { model_data: modelData, ...rest } = project;
  return { ...rest, objects: unpackModelData(project.objects, modelData) };
}
