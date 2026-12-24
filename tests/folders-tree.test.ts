import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flattenTree, getPlacementIssue, pathTo } from '../src/lib/folders/tree';

const f = (id: number, parent_id: number | null, name = `c${id}`) => ({ id, name, parent_id });
// 1 > 2 > 3 > 4 > 5, y 6 aparte
const chain = [f(1, null), f(2, 1), f(3, 2), f(4, 3), f(5, 4), f(6, null)];

test('ruta y orden del árbol', () => {
  assert.deepEqual(pathTo(chain, 3).map((x) => x.id), [1, 2, 3]);
  assert.deepEqual(pathTo(chain, 99), []);
  assert.deepEqual(pathTo([f(1, 2), f(2, 1)], 1).map((x) => x.id), [2, 1]);
  const tree = flattenTree([f(1, null, 'b10'), f(2, null, 'b9'), f(3, 1, 'z')]);
  assert.deepEqual(tree.map((x) => [x.folder.name, x.level]), [['b9', 0], ['b10', 0], ['z', 1]]);
});

test('no se permiten ciclos ni más de 5 niveles', () => {
  assert.match(getPlacementIssue(chain, 1, 3)!, /dentro de sí misma/);
  assert.match(getPlacementIssue(chain, 1, 1)!, /dentro de sí misma/);
  assert.match(getPlacementIssue(chain, null, 5)!, /5 niveles/);
  assert.match(getPlacementIssue(chain, 1, 6)!, /5 niveles/);
  assert.match(getPlacementIssue(chain, null, 99)!, /ya no existe/);
  assert.equal(getPlacementIssue(chain, 2, 6), null);
  assert.equal(getPlacementIssue(chain, 2, null), null);
});
