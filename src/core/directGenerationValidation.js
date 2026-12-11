import { inspectDraft } from './generationQuality.js';
import { analyzeWalkability } from './walkability.js';

export function inspectDirectGenerationDraft(objects, mode, raw) {
  const issues = inspectDraft(objects, mode, { includeCollisions: false, includeNavigation: !raw });
  const starts = objects.filter(o => o.role === 'spawn');
  if (!raw && !issues.length && starts.length && (starts.length > 1 || objects.some(o => ['goal', 'checkpoint', 'exit', 'objective'].includes(o.role)))) {
    const navigation = analyzeWalkability(objects);
    issues.push(...navigation.issues);
    if (navigation.status !== 'checked') issues.push('歩行経路を検証できる範囲へ調整してください。検証上限の結果を成功扱いにしないでください。');
  }
  return [...new Set(issues)];
}
