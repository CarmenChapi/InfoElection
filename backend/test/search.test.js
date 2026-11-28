import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSearchQuery, findExcerpts } from '../src/search.js';

function search(topic, pages, options) {
  return findExcerpts(pages, createSearchQuery(topic), options);
}

test('detecta categorías por sinónimos ignorando mayúsculas y tildes', () => {
  assert.deepEqual(createSearchQuery('ATENCIÓN PRIMARIA').categories, ['sanidad']);
  assert.deepEqual(createSearchQuery('Arrendamiento').categories, ['vivienda']);
  assert.deepEqual(createSearchQuery('Emancipación').categories, ['vivienda', 'juventud']);
});

test('una consulta por arrendamiento recupera pasajes que dicen alquiler', () => {
  const general = { page: 10, text: 'Vivienda, hipoteca, desahucio, inmobiliario, inmuebles y suelo urbanizable.' };
  const page = { page: 12, text: 'Ampliaremos las ayudas al alquiler para los hogares con rentas bajas.' };
  const [excerpt] = search('ARRENDAMIENTO', [general, page]);
  assert.equal(excerpt.page, page.page);
  assert.equal(excerpt.text, page.text);
});

test('recupera una expresión equivalente desde la sigla y desde el nombre completo', () => {
  const pages = [
    { page: 10, text: 'Se actualizará el salario mínimo interprofesional.' },
    { page: 11, text: 'Se revisarán las condiciones para aplicar el SMI.' },
  ];
  assert.deepEqual(search('smi', pages).map(({ page }) => page), [11, 10]);
  assert.deepEqual(search('salario mínimo interprofesional', pages).map(({ page }) => page), [10, 11]);
});

test('topicIndex localiza un fragmento etiquetado usando el texto original de su página', () => {
  const original = 'Aumentaremos el parque residencial. ● Cesión de suelo público.';
  const pages = [{ page: 14, text: original }];
  const index = {
    topicIndex: { vivienda: ['c1'] },
    chunks: [{ id: 'c1', page: 14, text: 'Aumentaremos el parque residen- cial. ●Cesión de suelo público.' }],
  };

  assert.deepEqual(search('arrendamiento', pages), []);
  const [excerpt] = search('arrendamiento', pages, { index, sections: [{ page: 14, title: 'Medidas', anchor: null }] });
  assert.deepEqual(excerpt, { page: 14, text: original, section: 'Medidas', related: true });
  assert.deepEqual(search('arrendamiento', pages, { mode: 'analysis', index }), []);
});

test('prioriza una coincidencia específica aunque no esté etiquetada', () => {
  const pages = [
    { page: 9, text: 'Vivienda, alquiler, hipoteca, desahucios y pisos turísticos.' },
    { page: 20, text: 'Revisaremos la regulación del arrendamiento urbano.' },
  ];
  const index = {
    topicIndex: { vivienda: ['c1'] },
    chunks: [{ id: 'c1', ...pages[0] }],
  };

  assert.deepEqual(search('arrendamiento urbano', pages, { index }).map(({ page }) => page), [20, 9]);
});

test('busca en todas las páginas aunque la consulta no tenga categoría', () => {
  const pages = [{ page: 10, text: 'El plan contempla un fondo para la apicultura.' }];
  assert.deepEqual(createSearchQuery('apicultura').categories, []);
  assert.equal(search('apicultura', pages)[0].text, pages[0].text);
});

test('ignora fragmentos etiquetados que no se pueden localizar en su página', () => {
  const pages = [
    { page: 11, text: 'Aumentaremos el parque residencial.' },
    { page: 12, text: 'Apoyaremos la restauración del patrimonio artístico.' },
  ];
  const index = {
    topicIndex: { vivienda: ['c1', 'ausente'] },
    chunks: [{ id: 'c1', page: 12, text: pages[0].text }],
  };
  assert.deepEqual(search('arrendamiento', pages, { index }), []);
});

test('las palabras clave se comparan como palabras completas', () => {
  const pages = [{ page: 12, text: 'La medida se adoptará al amparo de la Constitución.' }];
  assert.deepEqual(search('paro', pages), []);
});

test('da prioridad al tema específico de una pregunta escrita como una frase', () => {
  const pages = [
    { page: 9, text: 'Los partidos políticos podrán participar en el consejo.' },
    { page: 10, text: 'Aumentaremos el presupuesto de vivienda para rehabilitar edificios.' },
    { page: 11, text: 'Ampliaremos las ayudas a las familias que vivan en alquiler.' },
  ];
  const topic = '¿Qué proponen los partidos sobre el alquiler de vivienda?';
  assert.deepEqual(search(topic, pages).map(({ page }) => page), [11]);
  assert.deepEqual(search(topic, pages, { mode: 'analysis' }).map(({ page }) => page), [11]);
});

test('distingue las pensiones de jubilación de las pensiones de alimentos', () => {
  const pages = [
    { page: 20, text: 'Se garantizará el cobro de la pensión de alimentos a las familias.' },
    { page: 21, text: 'Revalorizaremos las pensiones de jubilación conforme al IPC.' },
  ];
  assert.deepEqual(search('Pensiones', pages).map(({ page }) => page), [21]);
  assert.deepEqual(search('Pensión de alimentos', pages).map(({ page }) => page), [20]);
});

test('evita coincidencias que solo contienen un calificativo de la consulta', () => {
  const pages = [
    { page: 20, text: 'Se agilizará la convocatoria anticipada de elecciones.' },
    { page: 21, text: 'Regularemos la jubilación anticipada en los trabajos penosos.' },
    { page: 22, text: 'Apoyaremos el traspaso de negocios de autónomos tras su jubilación.' },
  ];
  assert.deepEqual(search('jubilación anticipada', pages).map(({ page }) => page), [21]);
});

test('busca LGTB y sus variantes como un tema específico', () => {
  const pages = [
    { page: 15, text: 'Ampliaremos las medidas de igualdad salarial.' },
    { page: 24, text: 'Reforzaremos la protección de las personas LGTBI.' },
    { page: 25, text: 'Promoveremos la participación de las personas LGTBIQA+.' },
  ];
  for (const topic of ['lgtb', 'LGBT', 'LGTBI', 'LGTBIQ+', 'LGBTQIA+']) {
    assert.deepEqual(createSearchQuery(topic).categories, ['lgtbi']);
    assert.deepEqual(search(topic, pages).map(({ page }) => page), [24, 25]);
  }
});

test('recupera menciones a la LGTBIfobia como contexto para LGTB', () => {
  const page = { page: 35, text: 'Continuaremos luchando contra la LGTBIfobia.' };
  for (const mode of ['analysis', 'excerpts']) {
    assert.deepEqual(search('lgtb', [page], { mode }), [{ ...page, section: undefined, related: true }]);
  }
  const generic = { page: 36, text: 'Garantizaremos la igualdad de trato de las mujeres.' };
  assert.deepEqual(search('lgtb', [generic]), []);
  const rights = { page: 37, text: 'Presentaremos un plan de igualdad para las personas LGTBI.' };
  assert.deepEqual(search('lgtbifobia', [page, rights]).map(({ page }) => page), [35]);
});
