import {
  BoardData,
  BoardExtraFrame,
  BoardKey,
  BoardSectionVisibility,
  CatalogItem,
  CellTuple,
  ColDef,
  FormatConfig,
  FormatKey,
  PhotoState,
  StoreInfo,
  StoreState,
} from '../types';
import { syncBifeiraFromPranchaB } from '../utils/boardEditor';
import { buildSyncedSummaryInfo } from '../utils/boardSummarySync';

export const STORES: StoreInfo[] = [
  {
    id: 'cachamorra',
    name: 'Adonai Supermercados Cachamorra',
    addr: 'Estr. da Cachamorra, 1677 - Campo Grande, Rio de Janeiro - RJ, 23040-151',
  },
  {
    id: 'inhoaiba',
    name: 'Adonai Supermercados Inhoaíba',
    addr: 'Estr. de Inhoaíba, 32 - Inhoaíba, Rio de Janeiro - RJ, 23063-010',
  },
  {
    id: 'iraja',
    name: 'Adonai Supermercados Irajá',
    addr: 'R. Cisplatina, 9 - 11 - Irajá, Rio de Janeiro - RJ, 21235-070',
  },
  {
    id: 'jardim_monteiro',
    name: 'Adonai Supermercados Jardim Monteiro',
    addr: 'Estr. do Mato Alto - Campo Grande, Rio de Janeiro - RJ, 23036-150',
  },
  {
    id: 'mendanha',
    name: 'Adonai Supermercados Mendanha',
    addr: 'Estr. do Mendanha, 4517 - Campo Grande, Rio de Janeiro - RJ, 23092-002',
  },
  {
    id: 'padre_miguel',
    name: 'Adonai Supermercados Padre Miguel',
    addr: 'Av. Brasil, 31180 - Padre Miguel, Rio de Janeiro - RJ, 21725-001',
  },
  {
    id: 'recreio',
    name: 'Adonai Supermercados Recreio',
    addr: 'Estrada Benvindo de Novaes, 100 - Recreio dos Bandeirantes, Rio de Janeiro - RJ, 22795-712',
  },
  {
    id: 'rio_sao_paulo',
    name: 'Adonai Supermercados Rio São Paulo',
    addr: 'Rua Major Solon Ribeiro, 20 - Campo Grande, Rio de Janeiro - RJ, 23082-220',
  },
  {
    id: 'santa_margarida',
    name: 'Adonai Supermercados Santa Margarida',
    addr: 'R. Marcorama, 2 - Cosmos, Rio de Janeiro - RJ, 23068-000',
  },
  {
    id: 'santissimo',
    name: 'Adonai Supermercados Santíssimo',
    addr: 'Estr. do Lameirão, 1300 - Santíssimo, Rio de Janeiro - RJ, 23092-032',
  },
  {
    id: 'vargem_grande',
    name: 'Adonai Supermercados Vargem Grande',
    addr: 'Estr. dos Bandeirantes, 24880 - Vargem Grande, Rio de Janeiro - RJ, 22783-117',
  },
  {
    id: 'vargem_pequena',
    name: 'Adonai Supermercados Vargem Pequena',
    addr: 'Estr. dos Bandeirantes, 20074 - Vargem Pequena, Rio de Janeiro - RJ, 22783-550',
  },
  {
    id: 'vila_nova',
    name: 'Supermercado Adonai Vila Nova',
    addr: 'Estr. Santa Maria, 695 - Campo Grande, Rio de Janeiro - RJ, 23071-160',
  },
];

const CAT_RAW =
  '5479|Alcatra Extra Limpo|ATM|Bovinos;5478|Patinho Extra Limpo|ATM|Bovinos;5477|Medalhão Extra Limpo|ATM|Bovinos;5476|Strogonoff Extra Limpo|ATM|Bovinos;5474|Patinho Cubo E.L.|ATM|Bovinos;5473|Patinho Moído E.L.|ATM|Bovinos;5475|Acém Moído E.L.|ATM|Bovinos;3200|Coxão Mole Reserva|ATM|Bovinos;3205|Strog. Cx.Mole Res.|ATM|Bovinos;3161|Filé Mignon Reserva|ATM|Bovinos;5123|Bife Filé Mignon|B-3|Bovinos;5122|Medalhão Mignon|B-2|Bovinos;5121|Strogonoff Mignon|B-2|Bovinos;5087|Mignon Peça Traz|VÁC|Bovinos;259|Filé Mignon Peça|VÁC|Bovinos;2086|Filé Mignon PUL|VÁC|Bovinos;5112|Bife de Alcatra|B-3|Bovinos;5113|Baby Beef Alcatra|B-3|Bovinos;5114|Bombom Alcatra|B-4|Bovinos;5115|Medalhão Alcatra|B-2|Bovinos;5116|Strogonoff Alcatra|B-2|Bovinos;5117|Maminha Sanfonada|B-4|Bovinos;5118|Bife de Maminha|B-4|Bovinos;136|Alcatra Peça|VÁC|Bovinos;4317|Coração Alc. Maturatta|VÁC|Bovinos;5472|Coração Alc. PUL|VÁC|Bovinos;5207|Bombom PUL|VÁC|Bovinos;5206|Baby Beef PUL|VÁC|Bovinos;5199|Bombom Est. 92|VÁC|Bovinos;5196|Baby Beef Est. 92|VÁC|Bovinos;1957|Maminha Maturatta|VÁC|Bovinos;4828|Bife Contra Filé|B-3|Bovinos;5086|C.Filé Chuleta|B-3|Bovinos;5480|Contra Filé Grill|B-3|Bovinos;4829|Bife Ancho|B-3|Bovinos;4830|Bife Chorizo|B-3|Bovinos;5483|Bife de Tiras|B-3|Bovinos;5233|Bananinha C.Filé|B-2|Bovinos;152|Contra Filé Peça|VÁC|Bovinos;4318|Contra Filé Maturatta|VÁC|Bovinos;5500|C.Filé Chef Prem.|VÁC|Bovinos;799|C.Filé Entrecôte|VÁC|Bovinos;5209|Bife Ancho PUL|VÁC|Bovinos;5211|Chorizo PUL|VÁC|Bovinos;5198|Chorizo Est. 92|VÁC|Bovinos;5201|Entrecôte Est. 92|VÁC|Bovinos;4339|Ancho Maturatta|VÁC|Bovinos;805|Bife de Picanha|B-3|Bovinos;5083|Picanha Traz|VÁC|Bovinos;4343|Picanha Maturatta|VÁC|Bovinos;5204|Picanha Est. 92|VÁC|Bovinos;5205|Picanha PUL|VÁC|Bovinos;1062|Picanha Na Brasa|VÁC|Bovinos;5092|Bife Coxão Mole|B-3|Bovinos;5090|Bife Chã Light|B-3|Bovinos;5091|Bife Milanesa|B-3|Bovinos;5095|Strogonoff de Chã|B-2|Bovinos;5094|Strog. à Francesa|B-2|Bovinos;157|Cx.Mole Peça|VÁC|Bovinos;5594|Flat Beef Cx.Mole|B-4|Bovinos;5100|Bife de Patinho|B-3|Bovinos;5101|Duck Beef|B-3|Bovinos;5102|Flan Beef|B-4|Bovinos;5098|Moída Patinho Esp.|B-2|Bovinos;163|Patinho Peça|VÁC|Bovinos;5103|Bife Lagarto|B-3|Bovinos;5104|Bife p/ Rolê|B-2|Bovinos;5591|Stretto L.Plano|B-4|Bovinos;5593|Palha Lagarto|B-4|Bovinos;162|Lagarto Peça|VÁC|Bovinos;CRIAR*|Red Beef L.Plano|B-4|Bovinos;3212*|Bife Coxão Duro|B-3|Bovinos;5106|Bife de Panela|B-3|Bovinos;5107|Músculo 1ª|B-4|Bovinos;5136|Bife Borboleta|B-4|Bovinos;5137|Bife Paris|B-3|Bovinos;5146|Bife à Mineira|B-3|Bovinos;5128|Pá / Paleta|B-3|Bovinos;5139|Bola da Pá|B-2|Bovinos;5142|Peixinho Sanf.|B-4|Bovinos;5132|Acém / Jardineira|B-3|Bovinos;5133|Cubos Sopa|B-3|Bovinos;5134|Assado Campestre|B-4|Bovinos;5135|Moída Dianteiro|B-2|Bovinos;5141|Moída Pá|B-2|Bovinos;5138|Strog. Pá Diant.|B-2|Bovinos;5140|Carne Esp.Churras|B-3|Bovinos;5093|Brochete Traz|B-3|Bovinos;5096|Carne de Sol|B-2|Bovinos;5084|Ossobuco|B-3|Bovinos;5486|Rabada E.L.|B-3|Bovinos;165|Acém Peça|VÁC|Bovinos;175|Peito Peça|VÁC|Bovinos;173|Pá Peça|VÁC|Bovinos;161|Fraldinha Bov.|VÁC|Bovinos;270|Fraldinha Mat.|VÁC|Bovinos;5555|Fralda Est.92|VÁC|Bovinos;5208|Cupim PUL|VÁC|Bovinos;5200|Cupim Est.92|VÁC|Bovinos;1501|Cupim Bovino|VÁC|Bovinos;268|Cupim Maturatta|VÁC|Bovinos;3861|Costela Tiras|VÁC|Bovinos;5127|Costela Diant.|VÁC|Bovinos;3461|Capa de Filé|VÁC|Bovinos;651|Assado Tiras|B-3|Bovinos;3762|Prime Rib|VÁC|Bovinos;4555|Tomahawk Angus|VÁC|Bovinos;3142|Kit Churrasco Adonai|KIT|Bovinos;1329|Kit Churrasco c/Cerv|KIT|Bovinos;5217|Kit Heineken|KIT|Bovinos;5191|Kit Monarca|KIT|Bovinos;EAN*|Pão de Alho|PCT|Diversos;EAN*|Queijo Coalho|PCT|Diversos;EAN*|Peixes|PCT|Diversos;1|Costela Suína Brasa|VÁC|Suínos;2175|Costela Barbecue|VÁC|Suínos;674|Costela Sadia Cong.|PCT|Suínos;3904|Costela Seara Cong.|PCT|Suínos;2010|Pernil Temp. Sadia|VÁC|Suínos;5170|Pernil Seara Ervas|VÁC|Suínos;2205|Lombo Temp. Sadia|VÁC|Suínos;1956|Lombo Temp. Aurora|VÁC|Suínos;3905|Picanha Suína Seara|VÁC|Suínos;4717|Picanha Temp. Sadia|VÁC|Suínos;404|Copa Lombo Brasa|VÁC|Suínos;3929|Panceta Churrasco|VÁC|Suínos;3671|Barriga Temp. Brasa|VÁC|Suínos;4241|Toscana Sadia|PCT|Suínos;1395|Toscana Seara|PCT|Suínos;996|Toscana Aurora|PCT|Suínos;2939|Ling. Suína Sadia|PCT|Suínos;2208|Calabresa Sadia|PCT|Suínos;2827|Bacon Perdigão|VÁC|Suínos;2589|Bacon Sadia|VÁC|Suínos;2923|Bacon Seara|VÁC|Suínos;5278|Torresmo Aurora|PCT|Suínos;5152|Mignon Suíno Seara|VÁC|Suínos;4357|Panceta Ceratti|VÁC|Suínos;4998|Copa Lombo BDJ|B-3|Suínos;3326|Copa Bife Seara|B-3|Suínos;4718|Bisteca Sadia|B-3|Suínos;951|Carré Suíno BDJ|B-3|Suínos;600|Carré Copa Lombo|B-3|Suínos;1328|Costela Suína Fresca|B-4|Suínos;2334|Costela Suína BDJ|B-4|Suínos;2666|Lombo Suíno BDJ|B-4|Suínos;355|Lombo Fatiado|B-3|Suínos;87|Pernil Suíno BDJ|B-4|Suínos;634|Pernil Picado|B-2|Suínos;601|Paleta Suína BDJ|B-4|Suínos;604|Chã Suína BDJ|B-3|Suínos;610|Patinho Suíno BDJ|B-3|Suínos;615|Lagarto Suíno BDJ|B-4|Suínos;595|Moída Suína BDJ|B-2|Suínos;635|Músculo Suíno BDJ|B-4|Suínos;640|Ossobuco Suíno|B-3|Suínos;2667|Barriga Suína BDJ|B-3|Suínos;4785|Ling. Toscana BDJ|B-3|Suínos;5148|Ling. Caracol BDJ|B-3|Suínos;5232|Calabresa Sadia BDJ|B-3|Suínos;5231|Calabresa Perdigão|B-3|Suínos;4875|Toscana Aurora BDJ|B-3|Suínos;532|Frango Int. Sadia|PCT|Aves;5296|Frango Assa Fácil|PCT|Aves;751|Galeto Sadia|PCT|Aves;4782|Chester Assa Fácil|PCT|Aves;1851|Ave Supreme|PCT|Aves;994|Fiesta Seara|PCT|Aves;1945|Blesser Aurora|PCT|Aves;956|Peru Sadia|PCT|Aves;38555|Filé Peito Seara 1kg|PCT|Aves;229|Peito Frango Cong.|PCT|Aves;220|Coxa/Sob. Dorso|PCT|Aves;217|Asa Congelada|PCT|Aves;221|Drumet Cong.|PCT|Aves;1156|Tulipa Cong.|PCT|Aves;218|Coração Pct|PCT|Aves;2832|Ling. Frango Sadia|PCT|Aves;507|Ling. Frango Aurora|PCT|Aves;1617|Ling. Frango Seara|PCT|Aves;4920|Filé Peito Frango|B-3|Aves;391|Bife Filé Peito|B-3|Aves;4653|Peito Cortado BDJ|B-3|Aves;287|Milanesa Frango|B-3|Aves;5495|Strog. Frango Prem.|B-2|Aves;2127|Strogonoff Frango|B-2|Aves;2662|Frango Desfiado|B-2|Aves;219|Coxa c/ Sobrecoxa|B-4|Aves;3734|Coxa/Sob. s/ Osso|B-3|Aves;250|Sobrecoxa Frango|B-4|Aves;5499|Sobrecoxa Prem.|B-4|Aves;4877|Asa Frango BDJ|B-3|Aves;4389|Asa Recheada|B-4|Aves;4873|Drumet BDJ|B-3|Aves;4880|Coração Frango BDJ|B-2|Aves;572201|Coração Pif Paf 1kg|B-3|Aves;225|Frango Passarinho|B-4|Aves;1470|Churras. Fgo Palito|B-3|Aves;4780|Ling. Frango BDJ|B-3|Aves;4876|Ling. Aurora BDJ|B-3|Aves;2300|Ling. C.Vale BDJ|B-3|Aves;226|Moela Frango|B-2|Aves;261|Fígado Frango|B-2|Aves;144|Pé de Galinha|B-2|Aves';

export const BASE_CATALOG: CatalogItem[] = CAT_RAW.split(';').map((x) => {
  const [c, n, t, p] = x.split('|');
  return { c, n, t, p };
});

export function detectTrayByName(n: string): string {
  const s = (n || '').toUpperCase();
  if (/\bEXTRA\b|\bRESERVA\b/.test(s)) return 'ATM';
  if (/STROG|MEDALH|ROL[EÊ]|CUBO|MO[IÍ]D|BANANINHA|DESFIAD|CORA[CÇ][AÃ]O.*BDJ|MOELA|F[IÍ]GADO|P[EÉ] DE GALINHA|PERNIL PICADO/.test(s))
    return 'B-2';
  if (/KIT/.test(s)) return 'KIT';
  if (/CONG|INTEIRO|ASSA F[AÁ]CIL|CHESTER|FIESTA|BLESSER|SUPREME|GALETO|PERU|1KG|TORRESMO|P[AÃ]O DE ALHO|COALHO|FRESCATTO|ALFRESCO/.test(s))
    return 'PCT';
  if (/PE[CÇ]A|PUL|MATURAT|EST[AÂ]NCIA|PRIME RIB|TOMAHAWK|ENTREC[OÔ]T|FRALD|CUPIM|CAPA|NA BRASA|CHEF PREM|BARBECUE|TEMP\.|CERATTI|BACON/.test(s))
    return 'VÁC';
  if (
    /BOMBOM|FLAT|FLAN|STRETTO|RED|PALHA|BORBOLETA|SANFONAD|ASSADO CAMPESTRE|M[UÚ]SCULO|MAMINHA|COSTELA SU[IÍ]NA.*BDJ|PERNIL.*BDJ|LOMBO SU[IÍ]NO BDJ|PALETA SU[IÍ]NA|COXA C\/ SOBRECOXA|SOBRECOXA|PASSARINHO|ASA RECHEADA/.test(
      s
    )
  )
    return 'B-4';
  return 'B-3';
}

function pg(t: string): CellTuple[][] {
  return t
    .trim()
    .split('\n')
    .map((r) => r.split(';').map((c) => c.split('|') as CellTuple));
}

function mkCols(arr: [string, string, string, number?][]): ColDef[] {
  return arr.map(([l, s, c, cm]) => ({ l, s, c, cm: cm || 50 }));
}

export const DEF_BOARDS: Record<BoardKey, BoardData> = {
  pa: {
    title: 'Prancha A • Portas 1–14 (Peixes, Apoio & Cortes Nobres)',
    badge: '7,00m • 14 Portas × 50cm',
    theme: 'theme-pa',
    cols: mkCols([
      ['Alfresco', 'P1', '#0369a1'],
      ['Frescatto', 'P2', '#0369a1'],
      ['Pão Alho', 'P3', '#b45309'],
      ['Pão Alho', 'P4', '#b45309'],
      ['Pão Alho', 'P5', '#b45309'],
      ['Pão Alho', 'P6', '#b45309'],
      ['Regina', 'P7', '#854d0e'],
      ['Godam/Quatá', 'P8', '#854d0e'],
      ['Nobres PUL', 'P9', '#991b1b'],
      ['Nobres PUL', 'P10', '#991b1b'],
      ['Maturatta', 'P11', '#991b1b'],
      ['Estância 92', 'P12', '#991b1b'],
      ['Grill/Churr.', 'P13', '#991b1b'],
      ['Peças Trad.', 'P14', '#991b1b'],
    ]),
    rows: [
      { n: 'PRAT. 1', s: 'TOPO' },
      { n: 'PRAT. 2', s: 'OLHOS' },
      { n: 'PRAT. 3', s: 'CINTURÃO' },
      { n: 'PRAT. 4', s: 'MÉDIA' },
      { n: 'PRAT. 5', s: 'INFERIOR' },
      { n: 'BASE', s: 'PESADOS', b: 1 },
    ],
    cells: pg(`Alfresco Emb.|EAN*|PCT;Frescatto Salmão|EAN*|PCT;Pão Alho Trad.|EAN*|PCT;Pão Alho Picante|EAN*|PCT;Pão Alho Ervas|EAN*|PCT;Pão Alho Bacon|EAN*|PCT;Coalho Regina|EAN*|PCT;Coalho Godam|EAN*|PCT;Picanha PUL|5205|VÁC;Filé Mignon PUL|2086|VÁC;Picanha Maturatta|4343|VÁC;Picanha Est. 92|5204|VÁC;Picanha Na Brasa|1062|VÁC;Filé Mignon Peça|259|VÁC
Alfresco Filé|EAN*|PCT;Frescatto Posta|EAN*|PCT;Pão Alho Trad.|EAN*|PCT;Pão Alho Picante|EAN*|PCT;Pão Alho Ervas|EAN*|PCT;Pão Alho Bacon|EAN*|PCT;Coalho Regina|EAN*|PCT;Coalho Godam|EAN*|PCT;Bife Ancho PUL|5209|VÁC;Chorizo PUL Sel.|5211|VÁC;Ancho Maturatta|4339|VÁC;Chorizo Est. 92|5198|VÁC;C.Filé Chef Prem.|5500|VÁC;Contra Filé Peça|152|VÁC
Alfresco Cam.|EAN*|PCT;Frescatto Tilápia|EAN*|PCT;Pão Alho Trad.|EAN*|PCT;Pão Alho Picante|EAN*|PCT;Pão Alho Ervas|EAN*|PCT;Pão Alho Esp.|EAN*|PCT;Regina Bordô|EAN*|PCT;Godam / Quatá|EAN*|PCT;Baby Beef PUL|5206|VÁC;Bombom PUL|5207|VÁC;C.Filé Maturatta|4318|VÁC;Entrecôte Est. 92|5201|VÁC;Prime Rib|3762|VÁC;Alcatra Bov. Peça|136|VÁC
Alfresco Emp.|EAN*|PCT;Frescatto Merluza|EAN*|PCT;Pão Alho Trad.|EAN*|PCT;Pão Alho Alho|EAN*|PCT;Pão Alho Queijo|EAN*|PCT;Pão Alho Esp.|EAN*|PCT;Regina Bordô|EAN*|PCT;Godam / Quatá|EAN*|PCT;Coração Alc. PUL|5472|VÁC;Fraldinha Bovina|161|VÁC;Coração Maturatta|4317|VÁC;Bombom Est. 92|5199|VÁC;Tomahawk Angus|4555|VÁC;Coxão Mole Peça|157|VÁC
Alfresco Kit|EAN*|PCT;Frescatto Peixes|EAN*|PCT;Pão Alho Trad.|EAN*|PCT;Pão Alho Alho|EAN*|PCT;Pão Alho Queijo|EAN*|PCT;Pão Alho Esp.|EAN*|PCT;Regina Pacote|EAN*|PCT;Quatá Palito|EAN*|PCT;Cupim Resf. PUL|5208|VÁC;Cupim Bovino|1501|VÁC;Fraldinha Maturatta|270|VÁC;Baby Beef Est. 92|5196|VÁC;Fralda Est. 92|5555|VÁC;Patinho Bov. Peça|163|VÁC
Alfresco Base|EAN*|PCT;Frescatto Base|EAN*|PCT;Pão Alho Base|EAN*|PCT;Pão Alho Base|EAN*|PCT;Pão Alho Base|EAN*|PCT;Pão Alho Base|EAN*|PCT;Regina Base|EAN*|PCT;Quatá Base|EAN*|PCT;Costela Bov. Tiras|3861|VÁC;Costela Bov. Diant.|5127|VÁC;Cupim Maturatta|268|VÁC;Cupim Bolinha E.92|5200|VÁC;Capa de Filé|3461|VÁC;Acém / Peito Peça|165|VÁC`),
    info: [
      ['P1 – P2 (1,00 m)', 'Peixes Frescatto / Linha Alfresco', 'EAN*', 'PCT'],
      ['P3 – P6 (2,00 m)', 'Pão de Alho (Blocagem por cor/sabor)', 'EAN*', 'PCT'],
      ['P7 – P8 (1,00 m)', 'Queijo Coalho Regina, Godam & Quatá', 'EAN*', 'PCT'],
      ['P9 – P12 (2,00 m)', 'Cortes Nobres PUL, Maturatta & Estância 92', '5205 / 4343', 'VÁC'],
      ['P13 – P14 (1,00 m)', 'Grill Especiais, Peças Tradicionais & Base Costela', '5500 / 3861', 'VÁC'],
    ],
  },
  pb: {
    title: 'Prancha B • Cortes Bovinos (15 + 5 ATM = 20 Frentes)',
    badge: 'P15–P20 (3,00m) • 15+5 = 20 Frentes',
    theme: 'theme-bov',
    cols: mkCols([
      ['Bifeira', 'F1 (P15)', '#0e223d', 14],
      ['Bifeira', 'F2 (P15)', '#0e223d', 14],
      ['Bifeira', 'F3 (P15)', '#0e223d', 14],
      ['Bifeira', 'F4 (P15)', '#0e223d', 14],
      ['Bifeira', 'F5 (P16)', '#0e223d', 14],
      ['Bifeira', 'F6 (P16)', '#0e223d', 14],
      ['Bifeira', 'F7 (P16)', '#0e223d', 14],
      ['Bifeira', 'F8 (P16)', '#0e223d', 14],
      ['Esp. B-4', 'F9 (P17)', '#1e3a8a', 14],
      ['Esp. B-4', 'F10 (P17)', '#1e3a8a', 14],
      ['Esp. B-4', 'F11 (P17)', '#1e3a8a', 14],
      ['Esp. B-4', 'F12 (P17)', '#1e3a8a', 14],
      ['Práticos', 'F13 (P18)', '#6b21a8', 14],
      ['Práticos', 'F14 (P18)', '#6b21a8', 14],
      ['Práticos', 'F15 (P18)', '#6b21a8', 14],
      ['ATM / Moída', 'F16 (P19)', '#111827', 18],
      ['ATM / Moída', 'F17 (P19)', '#111827', 18],
      ['ATM / Moída', 'F18 (P19)', '#111827', 18],
      ['ATM / Moída', 'F19 (P20)', '#111827', 18],
      ['ATM / Moída', 'F20 (P20)', '#111827', 18],
    ]),
    rows: [
      { n: 'PRAT. 1', s: 'TOPO' },
      { n: 'PRAT. 2', s: 'OLHOS' },
      { n: 'PRAT. 3', s: 'CINTURÃO' },
      { n: 'PRAT. 4', s: 'MÉDIA' },
      { n: 'PRAT. 5', s: 'INFERIOR' },
      { n: 'BASE', s: 'VÁC/AMAR.', b: 1 },
    ],
    cells: pg(`Bife Mignon|5123|B-3;Bife Picanha|805|B-3;Bife Alcatra|5112|B-3;Bife C.Filé|4828|B-3;Bife Ancho|4829|B-3;Bife Cx.Mole|5092|B-3;Bife Patinho|5100|B-3;Bife Paris|5137|B-3;Bombom Alc.|5114|B-4;Palha Lagarto|5593|B-4;Stretto L.Pl|5591|B-4;Borboleta Pá|5136|B-4;Medalhão Alc.|5115|B-2;Medalhão Mig.|5122|B-2;Strog. Alc.|5116|B-2;Alcatra E.L.|5479|ATM;Mignon Res.|3161|ATM;Cx.Mole Res.|3200|ATM;Medalhão E.L.|5477|ATM;Patinho E.L.|5478|ATM
Bife Mignon|5123|B-3;Bife Picanha|805|B-3;Bife Alcatra|5112|B-3;Bife C.Filé|4828|B-3;Bife Ancho|4829|B-3;Bife Cx.Mole|5092|B-3;Bife Patinho|5100|B-3;Bife Panela|5106|B-3;Bombom Alc.|5114|B-4;Palha Lagarto|5593|B-4;Stretto L.Pl|5591|B-4;Borboleta Pá|5136|B-4;Bife p/ Rolê|5104|B-2;Strog. Chã|5095|B-2;Strog. Alc.|5116|B-2;Pat.Moído E.L.|5473|ATM;Acém Moído E.L.|5475|ATM;Strog. E.L.|5476|ATM;Pat.Cubo E.L.|5474|ATM;Strog.Cx.M.Res|3205|ATM
Baby Beef|5113|B-3;Bife Chorizo|4830|B-3;Bife Alcatra|5112|B-3;Bife C.Filé|4828|B-3;C.Filé Grill|5480|B-3;Bife Cx.Mole|5092|B-3;Duck Beef|5101|B-3;Bife Panela|5106|B-3;Flat Beef|5594|B-4;Flan Beef|5102|B-4;Red Beef*|CRIAR*|B-4;Borboleta Pá|5136|B-4;Carne de Sol|5096|B-2;Strog. Chã|5095|B-2;Strog. Mig.|5121|B-2;Moída Pat.Esp|5098|B-2;Moída Diant.|5135|B-2;Moída Pá|5141|B-2;Bife Alcatra|5112|B-3;Bife C.Filé|4828|B-3
Bife Tiras|5483|B-3;Bife Chorizo|4830|B-3;Bife Lagarto|5103|B-3;Bife C.Filé|4828|B-3;C.Filé Grill|5480|B-3;Bife Light|5090|B-3;Bife Cx.Duro|3212*|B-3;Bife Milanesa|5091|B-3;Flat Beef|5594|B-4;Flan Beef|5102|B-4;Red Beef*|CRIAR*|B-4;Maminha Sanf.|5117|B-4;Bola da Pá|5139|B-2;Strog. Franc.|5094|B-2;Strog. Pá|5138|B-2;Moída Pat.Esp|5098|B-2;Moída Diant.|5135|B-2;Moída Pá|5141|B-2;Bombom Alc.|5114|B-4;Strog. Alc.|5116|B-2
C.Filé Chulet|5086|B-3;Assado Tiras|651|B-3;Bife Mineira|5146|B-3;Pá / Paleta|5128|B-3;Acém / Jard.|5132|B-3;Esp.Churras|5140|B-3;Brochete|5093|B-3;Bife Milanesa|5091|B-3;Bife Maminha|5118|B-4;Assado Camp.|5134|B-4;Músculo 1ª|5107|B-4;Peixinho Sanf|5142|B-4;Cubos Sopa|5133|B-3;Ossobuco|5084|B-3;Rabada E.L.|5486|B-3;Moída Pat.Esp|5098|B-2;Moída Diant.|5135|B-2;Moída Pá|5141|B-2;Bife Milanesa|5091|B-3;Bife p/ Rolê|5104|B-2
Costela Tiras|3861|VÁC;Costela Diant|5127|VÁC;Capa de Filé|3461|VÁC;C.Filé Peça|152|VÁC;Alcatra Peça|136|VÁC;Cx.Mole Peça|157|VÁC;Patinho Peça|163|VÁC;Lagarto Peça|162|VÁC;Maminha Mat.|1957|VÁC;Fraldinha Bov|161|VÁC;Cupim Bovino|1501|VÁC;Acém Peça|165|VÁC;Peito Peça|175|VÁC;Pá Peça|173|VÁC;Kit Churrasco|3142|KIT;Moída Diant.|5135|B-2;Moída Pá|5141|B-2;Cubos Sopa|5133|B-3;Ossobuco|5084|B-3;Rabada E.L.|5486|B-3`),
    info: [
      ['F1 – F8 (P15–P16)', 'Bifeira Tradicional (Bifes & Grill) + Base Vácuo', '5123 / 4828', 'B-3 / VÁC'],
      ['F9 – F12 (P17)', 'Especiais Anatômicos & Sanfonados + Base Vácuo', '5114 / 5594', 'B-4 / VÁC'],
      ['F13 – F15 (P18)', 'Praticidade (Medalhões, Strogonoffs, Rolê) + Base', '5115 / 5116', 'B-2 / VÁC'],
      ['F16 – F20 (P19–P20 Topo/Olhos)', 'Bandejas Pretas ATM (Extra Limpo / Reserva Friboi)', '5473 – 5479', 'ATM'],
      ['F16 – F20 (P19–P20 Cint./Base)', 'Bandejas Amarelas de Preparação & Carne Moída', '5098 / 5135', 'B-2 / B-3'],
    ],
  },
  bov: {
    title: 'Bifeira Padrão (18 Colunas)',
    badge: '🐂 Bifeira 18 Cols',
    theme: 'theme-bov',
    cols: mkCols([
      ['Churrasco', 'F1', '#c2410c'],
      ['Churrasco', 'F2', '#c2410c'],
      ['Kits/Nobre', 'F3', '#c2410c'],
      ['C.Filé', 'F4', '#0e223d'],
      ['Grill', 'F5', '#0e223d'],
      ['Alcatra', 'F6', '#0e223d'],
      ['Patinho', 'F7', '#0e223d'],
      ['Panela', 'F8', '#0e223d'],
      ['Paris', 'F9', '#0e223d'],
      ['B-4 Esp.', 'F10', '#1e3a8a'],
      ['B-4 Esp.', 'F11', '#1e3a8a'],
      ['B-4 Esp.', 'F12', '#1e3a8a'],
      ['Sanfon.', 'F13', '#1e3a8a'],
      ['Práticos', 'F14', '#6b21a8'],
      ['Práticos', 'F15', '#6b21a8'],
      ['Práticos', 'F16', '#6b21a8'],
      ['Moída', 'F17', '#111827'],
      ['Moída', 'F18', '#111827'],
    ]),
    rows: [
      { n: 'PRAT. 1', s: 'TOPO' },
      { n: 'PRAT. 2', s: 'OLHOS' },
      { n: 'PRAT. 3', s: 'CINTURÃO' },
      { n: 'PRAT. 4', s: 'BAIXA' },
      { n: 'PRAT. 5', s: 'BASE', b: 1 },
    ],
    cells: pg(`Pão de Alho|EAN*|PCT;Pão de Alho|EAN*|PCT;Kit Churrasco|3142|KIT;Kit c/ Cerv|1329|KIT;Kit Heineken|5217|KIT;Kit Monarca|5191|KIT;Bife Patinho|5100|B-3;Bife Cx.Mole|5092|B-3;Bife Paris|5137|B-3;Bombom Alc.|5114|B-4;Palha Lagarto|5593|B-4;Stretto L.Pl|5591|B-4;Borboleta Pá|5136|B-4;Medalhão Alc.|5115|B-2;Medalhão Mig.|5122|B-2;Strog. Chã|5095|B-2;Moída Patinho|5098|B-2;Moída Pat.E.L|5473|ATM
Pão de Alho|EAN*|PCT;Pão de Alho|EAN*|PCT;Bife Picanha|805|B-3;Bife C.Filé|4828|B-3;Bife Ancho|4829|B-3;Bife Alcatra|5112|B-3;Bife Patinho|5100|B-3;Bife Panela|5106|B-3;Bife Paris|5137|B-3;Bombom Alc.|5114|B-4;Palha Lagarto|5593|B-4;Stretto L.Pl|5591|B-4;Borboleta Pá|5136|B-4;Bife p/ Rolê|5104|B-2;Strog. Alc.|5116|B-2;Strog. Chã|5095|B-2;Moída Patinho|5098|B-2;Moída Pat.E.L|5473|ATM
Brochete|5093|B-3;Esp.Churras|5140|B-3;Bife Picanha|805|B-3;Bife C.Filé|4828|B-3;Bife Ancho|4829|B-3;Baby Beef|5113|B-3;Duck Beef|5101|B-3;Bife Panela|5106|B-3;Bife Lagarto|5103|B-3;Flat Beef|5594|B-4;Flan Beef|5102|B-4;Red Beef*|CRIAR*|B-4;Borboleta Pá|5136|B-4;Strog. Pat.|5476|ATM;Strog. Alc.|5116|B-2;Strog. Chã|5095|B-2;Moída Patinho|5098|B-2;Moída Pat.E.L|5473|ATM
Bananinha|5233|B-2;Assado Tiras|651|B-3;Bife Mignon|5123|B-3;Bife C.Filé|4828|B-3;Bife Chorizo|4830|B-3;Bife Cx.Mole|5092|B-3;Bife Cx.Duro|3212*|B-3;Bife Mineira|5146|B-3;Pá / Paleta|5128|B-3;Flat Beef|5594|B-4;Flan Beef|5102|B-4;Red Beef*|CRIAR*|B-4;Maminha Sanf.|5117|B-4;Strog. Pat.|5476|ATM;Strog. Mig.|5121|B-2;Strog. Franc.|5094|B-2;Moída Diant.|5135|B-2;Acém Moído|5475|ATM
Costela Tiras|3861|VÁC;Costela Diant|5127|VÁC;C.Filé Chulet|5086|B-3;C.Filé Grill|5480|B-3;Bife Tiras|5483|B-3;Bife Light|5090|B-3;Bife Milanesa|5091|B-3;Acém / Jard.|5132|B-3;Cubos Sopa|5133|B-3;Bife Maminha|5118|B-4;Assado Camp.|5134|B-4;Músculo 1ª|5107|B-4;Peixinho Sanf|5142|B-4;Cubos Pat.EL|5474|ATM;Bola da Pá|5139|B-2;Carne de Sol|5096|B-2;Moída Diant.|5135|B-2;Moída Pá|5141|B-2`),
    info: [
      ['FDS Churrasco', 'Picanha Na Brasa / Fatiada', '1062 / 805', 'Vác/B-3'],
      ['FDS Churrasco', 'Contra Filé Chef / Entrecôte', '5500 / 799', 'Vácuo'],
      ['FDS Churrasco', 'Prime Rib / Tomahawk Angus', '3762 / 4555', 'Vácuo'],
      ['FDS Churrasco', 'Fraldinha / Cupim Estância 92', '270 / 5200', 'Vácuo'],
    ],
  },
  sui: {
    title: 'Ilhas & Balcão Suínos',
    badge: '🐷 Suínos • Ilhas & Balcão',
    theme: 'theme-sui',
    cols: mkCols([
      ['Ilha Temp.', 'F1', '#0e223d'],
      ['Ilha Temp.', 'F2', '#0e223d'],
      ['Ilha Temp.', 'F3', '#0e223d'],
      ['Ilha Ling.', 'F4', '#0e223d'],
      ['Ilha Ling.', 'F5', '#0e223d'],
      ['Ilha Bacon', 'F6', '#0e223d'],
      ['Balcão BDJ', 'F7', '#be185d'],
      ['Balcão BDJ', 'F8', '#be185d'],
      ['Balcão BDJ', 'F9', '#be185d'],
      ['Balcão BDJ', 'F10', '#be185d'],
      ['Balcão BDJ', 'F11', '#be185d'],
      ['Balcão BDJ', 'F12', '#be185d'],
    ]),
    rows: [
      { n: 'PRAT. 1', s: 'TOPO' },
      { n: 'PRAT. 2', s: 'OLHOS' },
      { n: 'PRAT. 3', s: 'CINTURÃO' },
      { n: 'PRAT. 4', s: 'BASE', b: 1 },
    ],
    cells: pg(`Costela Brasa|1|VÁC;Costela Barb.|2175|VÁC;Pernil Sadia|2010|VÁC;Lombo Sadia|2205|VÁC;Picanha Seara|3905|VÁC;Copa Na Brasa|404|VÁC;Copa Lombo BDJ|4998|B-3;Bisteca Sadia|4718|B-3;Carré Suíno|951|B-3;Costela Fresca|1328|B-4;Lombo Suíno|2666|B-4;Pernil BDJ|87|B-4
Costela Sadia|674|PCT;Costela Seara|3904|PCT;Pernil Seara|5170|VÁC;Lombo Aurora|1956|VÁC;Picanha Sadia|4717|VÁC;Panceta Seara|3929|VÁC;Copa Bife|3326|B-3;Carré Copa|600|B-3;Lombo Fatiado|355|B-3;Costela BDJ|2334|B-4;Paleta Suína|601|B-4;Pernil Picado|634|B-2
Toscana Sadia|4241|PCT;Toscana Seara|1395|PCT;Toscana Aurora|996|PCT;Ling. Sadia|2939|PCT;Calab. Sadia|2208|PCT;Barriga Brasa|3671|VÁC;Chã Suína|604|B-3;Patinho Suíno|610|B-3;Barriga BDJ|2667|B-3;Lagarto Suíno|615|B-4;Músculo Suíno|635|B-4;Moída Suína|595|B-2
Bacon Perdigão|2827|VÁC;Bacon Sadia|2589|VÁC;Bacon Seara|2923|VÁC;Torresmo Aur.|5278|PCT;Mignon Suíno|5152|VÁC;Panceta Cer.|4357|VÁC;Toscana BDJ|4785|B-3;Tosc. Aurora|4875|B-3;Ling. Caracol|5148|B-3;Calab. Sadia|5232|B-3;Calab. Perdigão|5231|B-3;Ossobuco Suíno|640|B-3`),
    info: [
      ['Ilha Temperados', 'Costela Brasa, Pernil, Lombo, Picanha', '1 / 2010', 'VÁC'],
      ['Ilha Linguiças', 'Toscana Sadia/Seara/Aurora, Calabresa', '4241 / 1395', 'PCT'],
      ['Balcão Nobres', 'Copa Lombo, Bisteca, Carré, Costela', '4998 / 4718', 'B-3 / B-4'],
      ['Balcão Dia a Dia', 'Pernil, Paleta, Moída Suína, Ossobuco', '87 / 595', 'B-2 / B-4'],
    ],
  },
  ave: {
    title: 'Ilhas & Balcão Aves',
    badge: '🐔 Aves • Ilhas & Balcão',
    theme: 'theme-ave',
    cols: mkCols([
      ['Ilha Int.', 'F1', '#0e223d'],
      ['Ilha Int.', 'F2', '#0e223d'],
      ['Ilha Fest.', 'F3', '#0e223d'],
      ['Ilha Cong.', 'F4', '#0e223d'],
      ['Ilha Cong.', 'F5', '#0e223d'],
      ['Ilha Ling.', 'F6', '#0e223d'],
      ['Balcão BDJ', 'F7', '#a16207'],
      ['Balcão BDJ', 'F8', '#a16207'],
      ['Balcão BDJ', 'F9', '#a16207'],
      ['Balcão BDJ', 'F10', '#a16207'],
      ['Balcão BDJ', 'F11', '#a16207'],
      ['Balcão Miúdos', 'F12', '#a16207'],
    ]),
    rows: [
      { n: 'PRAT. 1', s: 'TOPO' },
      { n: 'PRAT. 2', s: 'OLHOS' },
      { n: 'PRAT. 3', s: 'CINTURÃO' },
      { n: 'PRAT. 4', s: 'BASE', b: 1 },
    ],
    cells: pg(`Frango Sadia|532|PCT;Assa Fácil|5296|PCT;Galeto Sadia|751|PCT;Chester Assa|4782|PCT;Ave Supreme|1851|PCT;Fiesta Seara|994|PCT;Filé Peito|4920|B-3;Bife Peito|391|B-3;Peito Cortado|4653|B-3;Milanesa Fgo|287|B-3;Strog. Prem.|5495|B-2;Fgo Desfiado|2662|B-2
Peito Seara 1kg|38555|PCT;Peito Cong.|229|PCT;Coxa/Sob Cong|220|PCT;Asa Cong.|217|PCT;Blesser Aurora|1945|PCT;Peru Sadia|956|PCT;Coxa/Sobrecoxa|219|B-4;Coxa s/ Osso|3734|B-3;Sobrecoxa|250|B-4;Sobrecoxa Prem|5499|B-4;Strog. Frango|2127|B-2;Coração BDJ|4880|B-2
Drumet Cong.|221|PCT;Tulipa Cong.|1156|PCT;Coração Pct|218|PCT;Ling. Sadia|2832|PCT;Ling. Aurora|507|PCT;Ling. Seara|1617|PCT;Asa BDJ|4877|B-3;Asa Recheada|4389|B-4;Drumet BDJ|4873|B-3;Fgo Passarinho|225|B-4;Churras. Palito|1470|B-3;Coração PifPaf|572201|B-3
Frango Sadia|532|PCT;Peito Seara 1kg|38555|PCT;Coxa/Sob Cong|220|PCT;Asa Cong.|217|PCT;Ling. Sadia|2832|PCT;Coração Pct|218|PCT;Ling. Fgo BDJ|4780|B-3;Ling. Aurora|4876|B-3;Ling. C.Vale|2300|B-3;Moela Frango|226|B-2;Fígado Frango|261|B-2;Pé de Galinha|144|B-2`),
    info: [
      ['Ilha Inteiros', 'Frango Inteiro, Assa Fácil, Chester, Galeto', '532 / 5296', 'PCT'],
      ['Ilha Cortes', 'Filé Seara 1kg, Coxa/Sob., Asa, Drumet', '38555 / 220', 'PCT'],
      ['Balcão Cortes', 'Filé Peito, Milanesa, Strogonoff, Desfiado', '4920 / 5495', 'B-2 / B-3'],
      ['Balcão Miúdos', 'Coração, Moela, Fígado, Linguiça Frango', '4880 / 226', 'B-2 / B-3'],
    ],
  },
};

export const FORMATS: Record<FormatKey, FormatConfig> = {
  a5: {
    label: 'A5 (Epson L15160) • 210 × 148 mm',
    css: '@page{size:210mm 148mm;margin:4mm;}',
    pZoom: 0.50,
    boxW: '202mm',
    boxH: '140mm',
    w: 1485,
    h: 1050,
    wide: false,
  },
  b5: {
    label: 'B5 (JIS) Epson • 257 × 182 mm',
    css: '@page{size:257mm 182mm;margin:4mm;}',
    pZoom: 0.62,
    boxW: '248mm',
    boxH: '173mm',
    w: 1485,
    h: 1050,
    wide: false,
  },
  a4: {
    label: 'A4 Paisagem • 297 × 210 mm (Enquadramento Centralizado)',
    css: '@page{size:A4 landscape;margin:4mm;}',
    pZoom: 0.71,
    boxW: '288mm',
    boxH: '200mm',
    w: 1485,
    h: 1050,
    wide: false,
  },
  b4: {
    label: 'B4 (JIS) Epson • 364 × 257 mm',
    css: '@page{size:364mm 257mm;margin:5mm;}',
    pZoom: 0.88,
    boxW: '353mm',
    boxH: '246mm',
    w: 1485,
    h: 1050,
    wide: false,
  },
  tabloid: {
    label: '11×17" Duplo Carta (Epson) • 431,8 × 279,4 mm',
    css: '@page{size:17in 11in;margin:5mm;}',
    pZoom: 0.96,
    boxW: '420mm',
    boxH: '268mm',
    w: 1485,
    h: 1050,
    wide: false,
  },
  a3: {
    label: 'A3 Mural (Epson L15160) • 420 × 297 mm',
    css: '@page{size:A3 landscape;margin:5mm;}',
    pZoom: 1.01,
    boxW: '408mm',
    boxH: '285mm',
    w: 1485,
    h: 1050,
    wide: false,
  },
  a2: {
    label: 'A2 Cartaz • 594 × 420 mm',
    css: '@page{size:594mm 420mm;margin:6mm;}',
    pZoom: 1.43,
    boxW: '580mm',
    boxH: '406mm',
    w: 1485,
    h: 1050,
    wide: false,
  },
  a1: {
    label: 'A1 Painel • 841 × 594 mm',
    css: '@page{size:841mm 594mm;margin:8mm;}',
    pZoom: 2.02,
    boxW: '822mm',
    boxH: '575mm',
    w: 1485,
    h: 1050,
    wide: false,
  },
  '16x9': {
    label: 'Widescreen 16:9 • 1600 × 900 px',
    css: '@page{size:423mm 238mm;margin:0;}',
    pZoom: 1.0,
    boxW: '423mm',
    boxH: '238mm',
    w: 1600,
    h: 900,
    wide: true,
  },
  master: {
    label: 'Mosaico Master • Várias Folhas',
    css: '@page{size:A4 landscape;margin:4mm;}',
    pZoom: 0.71,
    boxW: '288mm',
    boxH: '200mm',
    w: 1485,
    h: 1050,
    wide: false,
  },
};

export function trayClass(t: string, _ri?: number, _ci?: number, _bKey?: BoardKey): string {
  const code = (t || '').trim().toUpperCase();
  if (code === 'VÁC' || code === 'VAC') return 'vac';
  if (code === 'KIT') return 'kit';
  if (code === 'PCT') return 'pct';
  if (code === 'ATM') return 'atm';
  if (code === 'B-2') return 'b2';
  if (code === 'B-3') return 'b3';
  if (code === 'B-4') return 'b4';
  return '';
}

export function createDefaultPhotoState(): PhotoState {
  return {
    src: null,
    x: 0,
    y: 0,
    zoom: 1,
    stretchX: 1,
    stretchY: 1,
    rot90: 0,
    tilt: 0,
    fit: 'cover',
    locked: false,
  };
}

export function createDefaultPhotos(): Record<BoardKey, PhotoState> {
  return {
    pa: createDefaultPhotoState(),
    pb: createDefaultPhotoState(),
    bov: createDefaultPhotoState(),
    sui: createDefaultPhotoState(),
    ave: createDefaultPhotoState(),
  };
}

export function createBoardExtraFrame(
  index: number,
  boardKey: BoardKey
): BoardExtraFrame {
  const num = index + 1;
  if (boardKey === 'bov') {
    const defaultTitles = [
      'Quadro 1 • Detalhe Bifeira / Ponta',
      'Quadro 2 • Exposição & Cortes',
    ];
    return {
      id: `q${num}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: defaultTitles[index] || `Quadro ${num} • Complemento Bifeira`,
      subtitle: 'Complemento do Projeto Bifeira',
      photo: createDefaultPhotoState(),
    };
  }
  if (boardKey === 'pb') {
    const defaultTitles = [
      'Quadro 1 • Balcão Complementar',
      'Quadro 2 • Destaque ATM / Cortes',
    ];
    return {
      id: `q${num}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: defaultTitles[index] || `Quadro ${num} • Complemento P15–P20`,
      subtitle: 'Complemento P15–P20',
      photo: createDefaultPhotoState(),
    };
  }
  return {
    id: `q${num}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: `Quadro Complementar ${num}`,
    subtitle: 'Complemento do Projeto',
    photo: createDefaultPhotoState(),
  };
}

export function createDefaultBoardFramesForKey(
  boardKey: BoardKey
): BoardExtraFrame[] {
  if (boardKey === 'bov') {
    return [
      {
        id: 'q1',
        title: 'Quadro 1 • Detalhe Bifeira / Ponta',
        subtitle: 'Complemento do Projeto Bifeira',
        photo: createDefaultPhotoState(),
      },
      {
        id: 'q2',
        title: 'Quadro 2 • Exposição & Cortes',
        subtitle: 'Complemento do Projeto Bifeira',
        photo: createDefaultPhotoState(),
      },
    ];
  }
  return [];
}

export function createDefaultBoardFrames(): Record<
  BoardKey,
  BoardExtraFrame[]
> {
  return {
    pa: createDefaultBoardFramesForKey('pa'),
    pb: createDefaultBoardFramesForKey('pb'),
    bov: createDefaultBoardFramesForKey('bov'),
    sui: createDefaultBoardFramesForKey('sui'),
    ave: createDefaultBoardFramesForKey('ave'),
  };
}

export const DEFAULT_BOARD_SECTION_VISIBILITY: BoardSectionVisibility = {
  showPhoto: true,
  showSummary: true,
  showGrid: true,
};

export function createDefaultBoardLayouts(): Record<BoardKey, BoardSectionVisibility> {
  return {
    pa: { ...DEFAULT_BOARD_SECTION_VISIBILITY },
    pb: { ...DEFAULT_BOARD_SECTION_VISIBILITY },
    bov: { ...DEFAULT_BOARD_SECTION_VISIBILITY },
    sui: { ...DEFAULT_BOARD_SECTION_VISIBILITY },
    ave: { ...DEFAULT_BOARD_SECTION_VISIBILITY },
  };
}

const STORE_OS_CODES: Record<string, string> = {
  cachamorra: 'CAC',
  inhoaiba: 'INH',
  iraja: 'IRJ',
  jardim_monteiro: 'JMT',
  mendanha: 'MDH',
  padre_miguel: 'PMG',
  recreio: 'REC',
  rio_sao_paulo: 'RSP',
  santa_margarida: 'SMG',
  santissimo: 'SNT',
  vargem_grande: 'VGR',
  vargem_pequena: 'VPQ',
  vila_nova: 'VLN',
};

export function getStoreOsCode(id: string, customCode?: string): string {
  if (customCode && customCode.trim()) {
    return customCode.trim().toUpperCase().slice(0, 8);
  }
  return STORE_OS_CODES[id] || id.slice(0, 3).toUpperCase();
}

export function createDefaultStoreState(id: string, customOsCode?: string): StoreState {
  const boards = JSON.parse(JSON.stringify(DEF_BOARDS)) as Record<BoardKey, BoardData>;
  boards.pb.info = buildSyncedSummaryInfo(boards.pb);
  boards.bov = syncBifeiraFromPranchaB(boards.pb);
  return {
    boards,
    bovSyncWithPb: true,
    summarySyncWithBoard: true,
    photos: createDefaultPhotos(),
    boardFrames: createDefaultBoardFrames(),
    boardLayout: createDefaultBoardLayouts(),
    osMeta: {
      num: `OS-${getStoreOsCode(id, customOsCode)}-001`,
      date: new Date().toISOString().slice(0, 10),
      shift: 'Manhã • Abertura',
      gerente: '',
      pereciveis: '',
      encarregado: '',
      acougueiro: '',
      obs: '',
    },
    osTasks: [],
  };
}
