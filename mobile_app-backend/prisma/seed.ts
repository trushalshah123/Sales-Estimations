// GrünERP Field — demo seed. Wipes all tables and creates date-relative data around "today".
// Run: pnpm db:seed   (re-runnable)
import 'dotenv/config';
import { fakerDE as faker } from '@faker-js/faker';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { addDays, today, ymd } from '../src/core/util.js';
import { AssetWriter, SIGNATURE_PNG_DATA_URL, billOfQuantities, drawingSvg, siteSvg, slugify } from './seed-assets.js';

faker.seed(42);
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const assets = new AssetWriter();

// ───────────────────────────── helpers
let seq = 0;
const nid = (p: string) => `${p}_${String(++seq).padStart(5, '0')}`;
const TODAY = today();
const day = (off: number) => addDays(TODAY, off);
/** Local wall-clock time on a date-only value. */
const at = (d: Date, h: number, m = 0) => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m);
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const isWorkDay = (off: number) => day(off).getUTCDay() !== 0 || (off >= -3 && off <= 0); // keep the demo-critical window populated
const pick = <T>(arr: T[], i: number): T => arr[((i % arr.length) + arr.length) % arr.length];
const year = new Date().getFullYear();
const NOW = new Date();

/** Hours a still-running entry counts for when calibrating planned hours (demo is assumed to be shown around midday). */
const elapsed = (NOW.getTime() - at(TODAY, 7, 50).getTime()) / 3600000;
const RUN_H = elapsed >= 1 && elapsed <= 8 ? elapsed : 4;

async function main() {
  // ───────────────────────────── wipe
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);

  const passwordHash = bcrypt.hashSync('demo1234', 10);

  // ───────────────────────────── teams
  const TEAM_DEFS = [
    ['Team 1 · Garden & Landscaping', '#2E7D32'],
    ['Team 2 · Paving & Natural Stone', '#B8860B'],
    ['Team 3 · Winter Maintenance & Grounds', '#1976D2'],
    ['Team 4 · Planting & Hedges', '#8E24AA'],
    ['Team 5 · Earthworks & Excavation', '#E64A19'],
    ['Team 6 · Retaining Walls & Construction', '#00838F'],
    ['Team 7 · Lawn & Green Space Care', '#6D4C41'],
  ] as const;
  const teams = TEAM_DEFS.map(([name, color], i) => ({ id: nid('team'), erpId: `GE-TEAM-${i + 1}`, name, code: `T${i + 1}`, color }));
  await prisma.team.createMany({ data: teams });

  // ───────────────────────────── users
  type Role = 'FIELD_EMPLOYEE' | 'TEAM_LEADER' | 'OFFICE_STAFF' | 'OPERATIONAL_MANAGER' | 'ADMINISTRATOR';
  type Lang = 'EN' | 'DE' | 'RU';
  type UserRow = { id: string; erpId: string; name: string; email: string; role: Role; language: Lang; phone: string; team: number | null; locationConsent: boolean };
  const users: UserRow[] = [];
  const usedEmails = new Set<string>();
  const phone = () => faker.helpers.replaceSymbols('+49 17# ########');
  const addUser = (name: string, email: string | null, role: Role, team: number | null, language: Lang = 'DE', locationConsent = false) => {
    let mail = email ?? `${slugify(name.split(' ')[0])}.${slugify(name.split(' ').slice(1).join(' '))}@gruen-demo.de`;
    while (usedEmails.has(mail)) mail = mail.replace('@', '1@');
    usedEmails.add(mail);
    const u: UserRow = { id: nid('usr'), erpId: `GE-EMP-${String(users.length + 101).padStart(3, '0')}`, name, email: mail, role, language, phone: phone(), team, locationConsent };
    users.push(u);
    return u;
  };
  addUser('Anna Schulz', 'teamleader@gruen-demo.de', 'TEAM_LEADER', 0, 'EN');
  addUser('Lukas Becker', 'employee@gruen-demo.de', 'FIELD_EMPLOYEE', 0, 'EN', true);
  addUser('Dmitri Ivanov', 'dmitri.ivanov@gruen-demo.de', 'FIELD_EMPLOYEE', 0, 'RU');
  addUser('Jonas Wolf', 'jonas.wolf@gruen-demo.de', 'FIELD_EMPLOYEE', 0, 'DE');
  addUser('Petra Wagner', 'office@gruen-demo.de', 'OFFICE_STAFF', null, 'EN');
  addUser('Claudia Neumann', 'office2@gruen-demo.de', 'OFFICE_STAFF', null, 'EN');
  addUser('Markus Hoffmann', 'manager@gruen-demo.de', 'OPERATIONAL_MANAGER', null, 'EN');
  addUser('Sven Krüger', 'admin@gruen-demo.de', 'ADMINISTRATOR', null, 'EN');
  const EXTRA = [2, 3, 2, 3, 2, 2]; // field employees besides the leader for teams 2..7
  EXTRA.forEach((n, i) => {
    const t = i + 1;
    const person = () => ({ first: faker.person.firstName(), last: faker.person.lastName() });
    const l = person();
    addUser(`${l.first} ${l.last}`, null, 'TEAM_LEADER', t);
    for (let k = 0; k < n; k++) {
      const p = person();
      addUser(`${p.first} ${p.last}`, null, 'FIELD_EMPLOYEE', t);
    }
  });
  const U = (email: string) => users.find((u) => u.email === email)!;
  const anna = U('teamleader@gruen-demo.de');
  const lukas = U('employee@gruen-demo.de');
  const dmitri = U('dmitri.ivanov@gruen-demo.de');
  const jonas = U('jonas.wolf@gruen-demo.de');
  const petra = U('office@gruen-demo.de');
  const claudia = U('office2@gruen-demo.de');
  const markus = U('manager@gruen-demo.de');
  const members = (t: number) => users.filter((u) => u.team === t);
  const leaderOf = (t: number) => users.find((u) => u.team === t && u.role === 'TEAM_LEADER')!;
  await prisma.user.createMany({
    data: users.map((u) => ({
      id: u.id,
      erpId: u.erpId,
      name: u.name,
      email: u.email,
      passwordHash,
      role: u.role,
      language: u.language,
      phone: u.phone,
      teamId: u.team === null ? null : teams[u.team].id,
      locationConsent: u.locationConsent,
      weeklyHours: 40,
      createdAt: at(day(-60), 9),
    })),
  });
  for (let t = 0; t < 7; t++) await prisma.team.update({ where: { id: teams[t].id }, data: { leaderId: leaderOf(t).id } });

  // ───────────────────────────── vehicles
  const VEH: [number, string, string, string][] = [
    [0, 'Mercedes Sprinter 316 CDI', 'Van', 'BI-GL 101'],
    [0, 'Brenderup trailer 2.7 t', 'Trailer', 'BI-GL 102'],
    [1, 'MAN TGE 3.180 tipper', 'Tipper', 'BI-GL 201'],
    [1, 'Mercedes Sprinter 314 CDI', 'Van', 'BI-GL 202'],
    [2, 'MAN TGE 3.140 with snow plough mount', 'Van', 'BI-GL 301'],
    [3, 'Mercedes Sprinter 316 CDI', 'Van', 'BI-GL 401'],
    [4, 'MAN TGE 3.180 tipper', 'Tipper', 'BI-GL 501'],
    [4, 'Humbaur tandem trailer 3.5 t', 'Trailer', 'BI-GL 502'],
    [5, 'Mercedes Sprinter 316 CDI', 'Van', 'BI-GL 601'],
    [5, 'MAN TGE 3.180 tipper', 'Tipper', 'BI-GL 602'],
    [6, 'Mercedes Sprinter 314 CDI', 'Van', 'BI-GL 701'],
  ];
  await prisma.vehicle.createMany({ data: VEH.map(([t, name, type, plate]) => ({ id: nid('veh'), plate, name, type, teamId: teams[t].id })) });

  // ───────────────────────────── equipment
  type EqDef = { name: string; kind: 'MACHINE' | 'TOOL'; team: number; status?: 'AVAILABLE' | 'IN_USE' | 'DEFECTIVE' | 'IN_REPAIR'; serial: string };
  const EQ: EqDef[] = [
    { name: 'Kubota mini excavator KX019', kind: 'MACHINE', team: 0, status: 'IN_USE', serial: 'KX019-48213' },
    { name: 'Wacker Neuson vibratory plate VP1550', kind: 'MACHINE', team: 0, serial: 'WN-VP-77012' },
    { name: 'Stihl hedge trimmer HSA 94 R', kind: 'MACHINE', team: 0, serial: 'ST-HSA-31120' },
    { name: 'Laser level Bosch GRL 400 H', kind: 'TOOL', team: 0, serial: 'BO-GRL-5521' },
    { name: 'Rubber mallet set', kind: 'TOOL', team: 0, serial: 'T1-RM-01' },
    { name: 'Bomag roller BW 80 AD', kind: 'MACHINE', team: 1, serial: 'BM-BW80-2290' },
    { name: 'Stihl stone saw TS 420', kind: 'MACHINE', team: 1, serial: 'ST-TS420-8821' },
    { name: 'Wacker Neuson vibratory plate VP1340', kind: 'MACHINE', team: 1, serial: 'WN-VP-66110' },
    { name: 'Rubber mallet set', kind: 'TOOL', team: 1, serial: 'T2-RM-01' },
    { name: 'Husqvarna ride-on mower R 316 TsX', kind: 'MACHINE', team: 2, status: 'DEFECTIVE', serial: 'HQ-R316-90417' },
    { name: 'Snow plough Schmidt Supra 2.4 m', kind: 'MACHINE', team: 2, serial: 'SC-SP24-1180' },
    { name: 'Salt spreader Epoke SKA 450', kind: 'MACHINE', team: 2, serial: 'EP-SKA-3320' },
    { name: 'Stihl leaf blower BR 600', kind: 'TOOL', team: 2, serial: 'ST-BR600-4412' },
    { name: 'Stihl hedge trimmer HSA 94 T', kind: 'MACHINE', team: 3, serial: 'ST-HSA-31188' },
    { name: 'Stihl chainsaw MS 261', kind: 'MACHINE', team: 3, serial: 'ST-MS261-7783' },
    { name: 'Makita cordless drill DDF486', kind: 'TOOL', team: 3, serial: 'MK-DDF-2210' },
    { name: 'Kubota mini excavator KX027-4', kind: 'MACHINE', team: 4, serial: 'KX027-50931' },
    { name: 'Bomag roller BW 100 AD', kind: 'MACHINE', team: 4, serial: 'BM-BW100-2411' },
    { name: 'Leica rotary laser Rugby 640', kind: 'TOOL', team: 4, serial: 'LE-RU640-1190' },
    { name: 'Wacker Neuson vibratory plate VP1550', kind: 'MACHINE', team: 5, serial: 'WN-VP-77044' },
    { name: 'Hilti cut-off grinder AG 230', kind: 'TOOL', team: 5, serial: 'HI-AG230-5510' },
    { name: 'Pallet truck 2.5 t', kind: 'TOOL', team: 5, serial: 'PT-25-0012' },
    { name: 'Husqvarna ride-on mower R 112iC', kind: 'MACHINE', team: 6, serial: 'HQ-R112-61022' },
    { name: 'Stihl brush cutter FS 131', kind: 'TOOL', team: 6, serial: 'ST-FS131-2204' },
    { name: 'Lawn scarifier Eliet Super Prof', kind: 'MACHINE', team: 6, serial: 'EL-SP-4408' },
    { name: 'Spade and rake set', kind: 'TOOL', team: 6, serial: 'T7-SR-01' },
  ];
  const equipment = EQ.map((e, i) => ({ ...e, id: nid('eq'), erpId: `GE-EQ-${String(i + 1).padStart(3, '0')}` }));
  await prisma.equipment.createMany({ data: equipment.map((e) => ({ id: e.id, erpId: e.erpId, name: e.name, kind: e.kind, serial: e.serial, status: e.status ?? 'AVAILABLE', teamId: teams[e.team].id })) });
  const eq = (part: string) => equipment.find((e) => e.name.includes(part))!;
  const mowerT3 = eq('R 316');

  // ───────────────────────────── materials
  const MATS: [string, string, number][] = [
    ['Natural stone paving 60x40 cm', 'm²', 180], // 0
    ['Concrete edge stone 100x25x5', 'pcs', 640], // 1
    ['Gravel 0/32', 't', 85], // 2
    ['Chippings 2/5', 't', 3.5], // 3 (low)
    ['Topsoil', 'm³', 42], // 4
    ['Lawn seed shade mix', 'kg', 12], // 5 (low)
    ['Hornbeam hedge plants 100-125 cm', 'pcs', 120], // 6
    ['Drainage pipe DN100', 'm', 240], // 7
    ['Geotextile 200 g/m²', 'm²', 520], // 8
    ['L-stone 100x65 cm', 'pcs', 28], // 9
    ['Bark mulch', 'm³', 36], // 10
    ['De-icing road salt', 't', 18], // 11
    ['Gritting chippings 2/5', 't', 9], // 12
    ['Cement CEM II 25 kg bag', 'pcs', 140], // 13
    ['Concrete paving 20x10 anthracite', 'm²', 260], // 14
    ['Paving sand 0/2', 't', 34], // 15
    ['Jointing mortar 25 kg bag', 'pcs', 96], // 16
    ['Granite boulders 300-500 mm', 'pcs', 14], // 17
    ['Pond liner EPDM 1.0 mm', 'm²', 60], // 18
    ['Organic lawn fertiliser', 'kg', 180], // 19
    ['Turf rolls', 'm²', 300], // 20
  ];
  const materials = MATS.map(([name, unit, stockQty], i) => ({ id: nid('mat'), erpNo: `MAT-${1001 + i}`, name, unit, stockQty }));
  await prisma.material.createMany({ data: materials });

  // ───────────────────────────── customers
  type CustDef = { name: string; contact: string; email: string; address: string; city: string; phone: string };
  const CUS: CustDef[] = [
    { name: 'Familie Meyer', contact: 'Thomas Meyer', email: 't.meyer@web.de', address: 'Brockhagener Straße 42', city: '33613 Bielefeld', phone: '+49 521 4418 7720' },
    { name: 'Familie Hartmann', contact: 'Sabine Hartmann', email: 'sabine.hartmann@gmx.de', address: 'Detmolder Straße 218', city: '33604 Bielefeld', phone: '+49 521 3392 118' },
    { name: 'Hausverwaltung Lindner GmbH (Wohnpark Sennestadt)', contact: 'Andrea Lindner', email: 'a.lindner@hv-lindner.de', address: 'Sennestadtring 12', city: '33689 Bielefeld', phone: '+49 5205 7731 0' },
    { name: 'Immobilien Ostwestfalen Verwaltung GmbH', contact: 'Ralf Brandt', email: 'r.brandt@iow-verwaltung.de', address: 'Eckendorfer Straße 90', city: '33609 Bielefeld', phone: '+49 521 5567 40' },
    { name: 'Familie Kaya', contact: 'Mehmet Kaya', email: 'm.kaya@t-online.de', address: 'Vennhofallee 31', city: '33689 Bielefeld', phone: '+49 5205 9120 55' },
    { name: 'Stadt Herford – Grünflächenamt', contact: 'Heike Dräger', email: 'h.draeger@herford.example', address: 'Auf der Freiheit 7', city: '32052 Herford', phone: '+49 5221 189 340' },
    { name: 'Familie Dr. Albrecht', contact: 'Dr. Katrin Albrecht', email: 'k.albrecht@albrecht-praxis.de', address: 'Carl-Miele-Straße 14', city: '33332 Gütersloh', phone: '+49 5241 7704 12' },
    { name: 'Hausverwaltung Brinkmann & Partner', contact: 'Jürgen Brinkmann', email: 'j.brinkmann@hv-brinkmann.de', address: 'Bielefelder Straße 156', city: '32051 Herford', phone: '+49 5221 5903 21' },
    { name: 'Familie Winkler', contact: 'Peter Winkler', email: 'peter.winkler@gmx.de', address: 'Schildescher Straße 77', city: '33611 Bielefeld', phone: '+49 521 8821 304' },
    { name: 'Rehm Logistik GmbH & Co. KG', contact: 'Sandra Rehm', email: 's.rehm@rehm-logistik.de', address: 'Industriestraße 25', city: '33332 Gütersloh', phone: '+49 5241 9930 0' },
    { name: 'Familie Schröder', contact: 'Hans Schröder', email: 'h.schroeder@web.de', address: 'Lindenstraße 9', city: '32049 Herford', phone: '+49 5221 8814 62' },
    { name: 'Stadt Gütersloh – Amt für Stadtgrün', contact: 'Birgit Köhler', email: 'b.koehler@guetersloh.example', address: 'Berliner Straße 70', city: '33330 Gütersloh', phone: '+49 5241 82 3105' },
  ];
  const customers = CUS.map((c, i) => ({ ...c, id: nid('cus'), erpId: `GE-CUS-${String(i + 1).padStart(3, '0')}` }));
  await prisma.customer.createMany({ data: customers.map((c) => ({ id: c.id, erpId: c.erpId, name: c.name, contactName: c.contact, phone: c.phone, email: c.email, address: c.address, city: c.city })) });

  // ───────────────────────────── projects (definitions)
  const M = { stone: 0, edge: 1, gravel: 2, chip: 3, soil: 4, seed: 5, hornbeam: 6, pipe: 7, geo: 8, lstone: 9, mulch: 10, salt: 11, grit: 12, cement: 13, cpaving: 14, sand: 15, mortar: 16, boulder: 17, liner: 18, fert: 19, turf: 20 };
  type Pos = [string, string, string, number, number]; // posNo, title, unit, qty, hours weight
  type ProjDef = {
    name: string; cust: number; kit: string; status: 'PLANNED' | 'ACTIVE' | 'COMPLETED'; start: number; end: number; ratio: number;
    desc: string; positions: Pos[]; special: string[]; req: string[]; mats: [number, number][]; site?: { address: string; city: string };
  };
  const PROJ: ProjDef[] = [
    {
      name: 'Garden redesign Familie Meyer', cust: 0, kit: 'garden', status: 'ACTIVE', start: -12, end: 9, ratio: 0.94,
      desc: 'Complete redesign of the rear garden with a natural stone terrace, new edging and a hornbeam hedge along the boundary. The existing beech hedge and the mature apple tree stay in place. The lawn area is prepared and re-seeded at the end.',
      positions: [['01.010', 'Excavation and topsoil stripping', 'm³', 38, 40], ['01.020', 'Gravel base layer 0/32, compacted', 't', 22, 28], ['02.010', 'Natural stone terrace paving 60x40', 'm²', 48, 70], ['02.020', 'Concrete edge stones in concrete bed', 'm', 64, 34], ['03.010', 'Planting beds and hornbeam hedge', 'pcs', 45, 24], ['03.020', 'Lawn preparation and seeding', 'm²', 180, 20]],
      special: ['Gate code 4711, dog in garden — keep gate closed', 'Protect existing beech hedge', 'Underground cable runs 40 cm along the fence — hand-dig only'],
      req: ['Customer has to leave at 9:00 — call 30 min before arrival', 'Park vans on the street, not on the driveway', 'Customer wants to approve the paving pattern before laying continues'],
      mats: [[M.stone, 48], [M.gravel, 22], [M.edge, 64], [M.hornbeam, 45], [M.seed, 25], [M.soil, 14], [M.chip, 8]],
    },
    {
      name: 'Terrace & natural stone paving Hartmann', cust: 1, kit: 'paving', status: 'ACTIVE', start: -8, end: 14, ratio: 0.72,
      desc: 'New 36 m² terrace in natural stone next to the garage with a drainage channel to the existing gully. Frost protection layer and bedding are built to the structural drawing. Joints are filled with jointing mortar.',
      positions: [['01.010', 'Excavation for terrace', 'm³', 21, 22], ['01.020', 'Frost protection layer', 'm³', 14, 18], ['02.010', 'Natural stone paving', 'm²', 36, 48], ['02.020', 'Drainage channel', 'm', 9, 8], ['02.030', 'Joint filling with mortar', 'm²', 36, 10]],
      special: ['Call customer 30 min before arrival', 'Garage door must stay accessible — work in two halves'],
      req: ['Customer works from home; keep noise low before 9:00', 'Neighbour access via side gate only'],
      mats: [[M.stone, 36], [M.gravel, 14], [M.sand, 6], [M.mortar, 24]],
    },
    {
      name: 'Courtyard paving Wohnpark Sennestadt', cust: 2, kit: 'paving', status: 'ACTIVE', start: -20, end: 12, ratio: 1.15,
      desc: 'Renewal of the inner courtyard of a residential complex: old asphalt is removed and replaced by concrete paving with new drainage channels and kerbs. Work is done in sections so residents keep access to the entrances.',
      positions: [['01.010', 'Remove old surface', 'm²', 420, 60], ['01.020', 'Base course and compaction', 'm²', 420, 70], ['02.010', 'Concrete paving 20x10 anthracite', 'm²', 420, 150], ['02.020', 'Drainage channels', 'm', 38, 30], ['03.010', 'Kerb stones', 'pcs', 210, 40]],
      special: ['Wear high-visibility vests — shared access road with delivery traffic', 'Hausmeister must be informed before using the water connection'],
      req: ['Keep one entrance free for residents at all times', 'Call the property manager if a waste container has to be moved'],
      mats: [[M.cpaving, 420], [M.gravel, 90], [M.sand, 30], [M.edge, 210]],
    },
    {
      name: 'Winter maintenance contract Gewerbepark Ost', cust: 3, kit: 'winter', status: 'ACTIVE', start: -40, end: 120, ratio: 0.66,
      desc: 'Seasonal winter service for the business park: snow clearing of paths and car parks and gritting on frost days. Standby service is guaranteed from 4:30 on weekdays. Each deployment is logged with times and grit quantities.',
      positions: [['01.010', 'Snow clearing paths and car parks', 'm²', 6200, 120], ['01.020', 'Gritting with de-icing salt', 'm²', 6200, 60], ['02.010', 'Standby service day', 'pcs', 30, 90]],
      special: ['Gate to the delivery yard is opened by the security desk — call 0521 5567 99', 'Do not pile snow in front of the fire exits'],
      req: ['Clear the main entrance and bus stop first', 'Photo of cleared areas after each deployment'],
      mats: [[M.salt, 10], [M.grit, 6]],
    },
    {
      name: 'Hedge planting & drainage Familie Kaya', cust: 4, kit: 'planting', status: 'ACTIVE', start: -9, end: 10, ratio: 0.74,
      desc: 'A new drainage trench with DN100 pipe is laid along the garden boundary, followed by a hornbeam hedge planted on the drained strip. The beds are mulched with bark to suppress weeds.',
      positions: [['01.010', 'Trench and drainage pipe DN100', 'm', 46, 30], ['01.020', 'Hornbeam hedge planting', 'm', 38, 28], ['02.010', 'Bark mulching', 'm³', 6, 10]],
      special: ['Dog in garden — ask before opening the gate', 'Neighbour has a cable in the trench line — mark and hand-dig'],
      req: ['Customer wants to choose the plant spacing on site', 'Call customer 30 min before arrival'],
      mats: [[M.pipe, 46], [M.hornbeam, 76], [M.mulch, 6], [M.geo, 60]],
    },
    {
      name: 'Playground surroundings Herford Ahmsen', cust: 5, kit: 'lawn', status: 'ACTIVE', start: -15, end: 16, ratio: 0.62,
      desc: 'Redesign of the surroundings of a municipal playground: new edging, lawn area and planting beds with bark mulch. The play equipment stays in use, so the working area is fenced in sections.',
      positions: [['01.010', 'Preparation of fall protection area', 'm²', 150, 40], ['01.020', 'Edging with edge stones', 'pcs', 90, 26], ['02.010', 'Lawn and planting areas', 'm²', 400, 36], ['02.020', 'Bark mulch layer', 'm³', 18, 16]],
      special: ['Playground stays open — keep barrier fences closed during breaks', 'No work during school break 10:00-10:30 on the east side'],
      req: ['Site contact is the caretaker, Mr. Lange', 'Photo documentation before and after each section'],
      mats: [[M.edge, 90], [M.mulch, 18], [M.seed, 18], [M.turf, 120]],
      site: { address: 'Ahmser Straße 45', city: '32051 Herford' },
    },
    {
      name: 'Retaining wall L-stones Albrecht', cust: 6, kit: 'wall', status: 'ACTIVE', start: -10, end: 13, ratio: 0.8,
      desc: 'Construction of a 22 m retaining wall with L-stones on a sloped plot, including concrete foundation, backfill and drainage behind the wall. Wall alignment is staked out with the surveyor.',
      positions: [['01.010', 'Foundation excavation', 'm³', 30, 24], ['01.020', 'Concrete foundation', 'm³', 12, 20], ['02.010', 'L-stone wall', 'pcs', 26, 52], ['02.020', 'Backfill and drainage', 'm', 22, 18]],
      special: ['Slope is unstable after rain — check the shoring every morning', 'Crane truck needs 4 m of free width on the street'],
      req: ['Customer is a doctor and works from the house until 18:00 — avoid noise at midday', 'Surveyor stakes must not be moved'],
      mats: [[M.lstone, 26], [M.cement, 60], [M.gravel, 40], [M.pipe, 22], [M.geo, 50]],
    },
    {
      name: 'Lawn renovation Residential Park Brinkmann', cust: 7, kit: 'lawn', status: 'ACTIVE', start: -11, end: 8, ratio: 0.58,
      desc: 'Scarifying, aerating, overseeding and fertilising the communal lawns of three apartment blocks. The hedges around the courtyards are trimmed in the same visit. The caretaker confirms the area before each day.',
      positions: [['01.010', 'Scarify and aerate lawn', 'm²', 3200, 30], ['01.020', 'Overseeding', 'm²', 3200, 24], ['01.030', 'Fertilising', 'm²', 3200, 10], ['02.010', 'Hedge trimming', 'm', 260, 28]],
      special: ['Residents park on the lawn side — ask the caretaker to clear the area', 'Collect all clippings, do not blow onto the street'],
      req: ['Notify the caretaker one day before each section', 'Do not water-sprinkle during frost warnings'],
      mats: [[M.seed, 64], [M.fert, 96]],
    },
    {
      name: 'Garden pond & water feature Winkler', cust: 8, kit: 'water', status: 'ACTIVE', start: -10, end: 18, ratio: 0.68,
      desc: 'A new garden pond with EPDM liner, a boulder shore and a planted shallow zone. The excavated soil is reused to model the planting bank.',
      positions: [['01.010', 'Pond excavation', 'm³', 24, 30], ['01.020', 'EPDM liner and protection fleece', 'm²', 48, 16], ['02.010', 'Granite boulder placement', 'pcs', 12, 14], ['02.020', 'Shore planting', 'm²', 20, 12]],
      special: ['Children play in the garden — secure the open excavation with fencing', 'Power outlet in the garage may be used for the pump'],
      req: ['Customer wants to pick the boulder positions on site', 'Call customer 30 min before arrival'],
      mats: [[M.liner, 48], [M.boulder, 12], [M.geo, 48], [M.soil, 10]],
    },
    {
      name: 'Parking area gravel surface Rehm Logistik', cust: 9, kit: 'earth', status: 'ACTIVE', start: -12, end: 9, ratio: 0.77,
      desc: 'Reconstruction of an unpaved staff parking area: subgrade, gravel base in layers and chippings top course with wheel stops. Operations continue next door, so working hours are restricted.',
      positions: [['01.010', 'Subgrade preparation', 'm²', 900, 44], ['01.020', 'Gravel base 0/32', 't', 260, 48], ['02.010', 'Chippings top layer', 't', 90, 24], ['02.020', 'Wheel stops', 'pcs', 24, 10]],
      special: ['Forklift traffic on the east side — wear high-visibility vests', 'Sign in at the gatehouse before entering'],
      req: ['No deliveries may be blocked between 6:00 and 8:00', 'Notify site manager Ms. Rehm before compaction work'],
      mats: [[M.gravel, 260], [M.chip, 90], [M.geo, 900]],
    },
    {
      name: 'Driveway paving Familie Schröder', cust: 10, kit: 'paving', status: 'COMPLETED', start: -25, end: -6, ratio: 0.82,
      desc: 'New driveway in concrete paving with concrete edging, built on a compacted base. The project was completed and accepted by the customer.',
      positions: [['01.010', 'Excavation', 'm³', 18, 20], ['01.020', 'Base layer and compaction', 'm²', 62, 14], ['02.010', 'Concrete paving', 'm²', 62, 40], ['02.020', 'Edge stones', 'm', 28, 12]],
      special: ['Customer car must be moved before 7:30', 'Protect the front hedge'],
      req: ['Call customer 30 min before arrival'],
      mats: [[M.cpaving, 62], [M.gravel, 18], [M.edge, 28]],
    },
    {
      name: 'Kindergarten outdoor area Gütersloh', cust: 11, kit: 'earth', status: 'PLANNED', start: 5, end: 30, ratio: 0.7,
      desc: 'Renewal of the outdoor area of a municipal kindergarten: removal of the old surface, new fall protection base, planting beds and a new fence. Work is scheduled in the holiday period so the children are not on site.',
      positions: [['01.010', 'Remove old surface', 'm²', 380, 36], ['01.020', 'Fall protection base', 'm²', 120, 30], ['02.010', 'Planting beds', 'm²', 90, 28], ['02.020', 'Fence posts', 'pcs', 40, 18]],
      special: ['Site is fenced — key at the caretaker', 'Keep all tools locked away at the end of the day'],
      req: ['Coordinate noisy work with the management of the kindergarten', 'Site contact Ms. Köhler'],
      mats: [[M.gravel, 30], [M.mulch, 12], [M.soil, 20]],
    },
  ];

  // ───────────────────────────── kits (checklist templates)
  const KITS: Record<string, string[]> = {
    garden: ['MATERIAL|Natural stone slabs 60x40|24|m²', 'MATERIAL|Gravel 0/32|3|t', 'MACHINERY|Mini excavator Kubota KX019|1|pcs', 'MACHINERY|Vibratory plate Wacker VP1550|1|pcs', 'TOOL|Rubber mallet|2|pcs', 'TOOL|Laser level|1|pcs', 'CONSUMABLE|Jointing sand|6|bags', 'PPE|Safety boots & gloves|4|sets', 'VEHICLE_LOADING|Load trailer with plate compactor|1|pcs', 'PROJECT_EQUIPMENT|Construction drawing (printed)|1|pcs'],
    paving: ['MATERIAL|Natural stone slabs 60x40|24|m²', 'MATERIAL|Paving sand 0/2|2|t', 'MACHINERY|Vibratory plate Wacker VP1340|1|pcs', 'MACHINERY|Stone saw Stihl TS 420|1|pcs', 'TOOL|Rubber mallet|2|pcs', 'TOOL|Laser level|1|pcs', 'CONSUMABLE|Jointing mortar 25 kg|6|bags', 'PPE|Safety boots & gloves|4|sets', 'PPE|Hearing and eye protection|4|sets', 'VEHICLE_LOADING|Load trailer with plate compactor|1|pcs'],
    planting: ['MATERIAL|Hornbeam hedge plants 100-125|40|pcs', 'MATERIAL|Bark mulch|3|m³', 'MACHINERY|Mini excavator Kubota KX027|1|pcs', 'TOOL|Spade and rake set|4|sets', 'TOOL|Hedge trimmer Stihl HSA 94|1|pcs', 'CONSUMABLE|Planting soil improver|10|bags', 'PPE|Safety boots & gloves|3|sets', 'VEHICLE_LOADING|Secure plants against wind on the load area|1|pcs'],
    winter: ['MATERIAL|De-icing road salt|2|t', 'MACHINERY|Snow plough Schmidt Supra 2.4 m|1|pcs', 'MACHINERY|Salt spreader Epoke SKA 450|1|pcs', 'TOOL|Snow shovel and ice scraper|4|sets', 'TOOL|Leaf blower Stihl BR 600|1|pcs', 'PPE|Winter safety clothing & high-visibility vest|3|sets', 'VEHICLE_LOADING|Mount snow plough on van|1|pcs', 'PROJECT_EQUIPMENT|Deployment log sheet|1|pcs'],
    wall: ['MATERIAL|L-stones 100x65|8|pcs', 'MATERIAL|Concrete C25/30 (delivery)|4|m³', 'MACHINERY|Mini excavator Kubota KX027|1|pcs', 'MACHINERY|Vibratory plate Wacker VP1550|1|pcs', 'TOOL|Spirit level 2 m|2|pcs', 'TOOL|Rotary laser Leica Rugby 640|1|pcs', 'CONSUMABLE|Formwork wedges and ties|1|sets', 'PPE|Helmet, safety boots & gloves|3|sets', 'VEHICLE_LOADING|Tipper with crane|1|pcs', 'PROJECT_EQUIPMENT|Structural drawing & staking plan|1|pcs'],
    lawn: ['MATERIAL|Lawn seed|20|kg', 'MATERIAL|Organic lawn fertiliser|30|kg', 'MACHINERY|Lawn scarifier Eliet Super Prof|1|pcs', 'MACHINERY|Ride-on mower Husqvarna R 112iC|1|pcs', 'TOOL|Brush cutter Stihl FS 131|1|pcs', 'TOOL|Spade and rake set|3|sets', 'CONSUMABLE|Petrol and two-stroke oil|20|l', 'PPE|Ear protection & safety boots|3|sets', 'VEHICLE_LOADING|Load mower on trailer and secure|1|pcs'],
    water: ['MATERIAL|Pond liner EPDM 1.0 mm|48|m²', 'MATERIAL|Granite boulders 300-500 mm|12|pcs', 'MACHINERY|Mini excavator Kubota KX019|1|pcs', 'TOOL|Spade and rake set|3|sets', 'TOOL|Laser level|1|pcs', 'CONSUMABLE|Protection fleece 300 g/m²|50|m²', 'PPE|Waders and gloves|3|sets', 'VEHICLE_LOADING|Crane or sack barrow for boulders|1|pcs'],
    earth: ['MATERIAL|Gravel 0/32|30|t', 'MATERIAL|Geotextile 200 g/m²|120|m²', 'MACHINERY|Mini excavator Kubota KX027|1|pcs', 'MACHINERY|Bomag roller BW 80 AD|1|pcs', 'TOOL|Rotary laser Leica Rugby 640|1|pcs', 'TOOL|Spade and rake set|3|sets', 'PPE|Helmet, safety boots & high-visibility vest|4|sets', 'VEHICLE_LOADING|Tipper with trailer|1|pcs', 'PROJECT_EQUIPMENT|Site plan & safety fence|1|sets'],
  };

  // ───────────────────────────── jobs
  const projects = PROJ.map((p, i) => {
    const base = p.site ?? { address: customers[p.cust].address, city: customers[p.cust].city };
    const spread = faker.number.float({ min: -0.04, max: 0.04, fractionDigits: 4 });
    const g = base.city.includes('Herford') ? { lat: 52.11, lng: 8.67 } : base.city.includes('Gütersloh') ? { lat: 51.91, lng: 8.38 } : { lat: 52.02, lng: 8.53 };
    return {
      ...p, idx: i, id: nid('prj'), erpNumber: `P-2026-01${String(i + 1).padStart(2, '0')}`, address: base.address, city: base.city,
      lat: r2(g.lat + spread * 2) + 0.00001, lng: r2(g.lng + spread * 3) + 0.00001,
      positionRows: p.positions.map(([posNo, title, unit, qty, hrs]) => ({ id: nid('sp'), posNo, title, unit, qty, hrs })),
      jobCounter: 0,
    };
  });

  type JobPos = { id: string; spId: string; qty: number; hours: number };
  type Job = {
    id: string; proj: number; team: number; off: number; date: Date; startTime: string; plannedHours: number; status: 'SCHEDULED' | 'IN_PROGRESS' | 'DONE';
    custReq: string; special: string; changedAt: Date | null; changeNote: string | null; positions: JobPos[];
  };
  const jobs: Job[] = [];
  const projectFor = (t: number, off: number): number => {
    switch (t) {
      case 0: return [-9, -6, -4, 3, 6].includes(off) ? 1 : 0;
      case 1: return ((off % 4) + 4) % 4 === 0 ? 8 : 2;
      case 2: return ((off % 2) + 2) % 2 === 0 ? 3 : 9;
      case 3: return ((off % 3) + 3) % 3 === 0 ? 8 : 4;
      case 4: return off <= -6 ? 10 : 5;
      case 5: return off >= 5 ? 11 : 6;
      default: return 7;
    }
  };
  const newJob = (t: number, off: number, proj: number, startTime: string, perPerson: number, status: Job['status']): Job => {
    const p = projects[proj];
    const n = p.jobCounter++;
    const count = 1 + (n % 3);
    const rows = p.positionRows;
    const start = (n * 2) % rows.length;
    const chosen = Array.from({ length: Math.min(count, rows.length) }, (_, k) => rows[(start + k) % rows.length]);
    const plannedHours = members(t).length * perPerson;
    const per = r2(plannedHours / chosen.length);
    const positions: JobPos[] = chosen.map((c, k) => ({
      id: nid('jp'), spId: c.id, qty: r1(c.qty * 0.11),
      hours: k === chosen.length - 1 ? r2(plannedHours - per * (chosen.length - 1)) : per,
    }));
    return {
      id: nid('job'), proj, team: t, off, date: day(off), startTime, plannedHours, status,
      custReq: pick(p.req, n), special: pick(p.special, n), changedAt: null, changeNote: null, positions,
    };
  };
  for (let t = 0; t < 7; t++) {
    for (let off = -10; off <= 7; off++) {
      if (!isWorkDay(off)) continue;
      if (t === 0 && off === 0) {
        const j1 = newJob(0, 0, 0, '07:30', 4.5, 'IN_PROGRESS');
        j1.special = PROJ[0].special[0];
        j1.custReq = PROJ[0].req[0];
        j1.changedAt = at(TODAY, 6, 45);
        j1.changeNote = 'Start moved from 08:00 to 07:30 by office';
        jobs.push(j1, newJob(0, 0, 1, '13:30', 3.5, 'SCHEDULED'));
        continue;
      }
      jobs.push(newJob(t, off, projectFor(t, off), t === 0 ? '08:00' : pick(['07:30', '08:00', '07:00'], t), 8, off < 0 ? 'DONE' : off === 0 && t === 0 ? 'IN_PROGRESS' : 'SCHEDULED'));
    }
  }
  const jobOf = (t: number, off: number, nth = 0) => jobs.filter((j) => j.team === t && j.off === off)[nth];
  const t1Today = jobOf(0, 0, 0);
  const t1Yesterday = jobOf(0, -1)!;

  // ───────────────────────────── absences
  type Abs = { id: string; user: UserRow; type: 'VACATION' | 'SICK' | 'OTHER'; from: number; to: number; status: 'REQUESTED' | 'APPROVED'; note: string; decidedBy: UserRow | null; created: Date };
  const t3Emp = members(2).filter((u) => u.role === 'FIELD_EMPLOYEE');
  const t5Emp = members(4).filter((u) => u.role === 'FIELD_EMPLOYEE');
  const t2Emp = members(1).filter((u) => u.role === 'FIELD_EMPLOYEE');
  const absences: Abs[] = [
    { id: nid('abs'), user: lukas, type: 'VACATION', from: 21, to: 28, status: 'REQUESTED', note: 'Family trip to the Baltic Sea', decidedBy: null, created: at(day(-1), 17, 5) },
    { id: nid('abs'), user: jonas, type: 'SICK', from: -1, to: -1, status: 'APPROVED', note: 'Reported sick by phone at 06:15', decidedBy: anna, created: at(day(-1), 6, 20) },
    { id: nid('abs'), user: t3Emp[0], type: 'VACATION', from: 5, to: 9, status: 'APPROVED', note: 'Annual leave', decidedBy: petra, created: at(day(-12), 10) },
    { id: nid('abs'), user: t5Emp[0], type: 'SICK', from: -3, to: -2, status: 'APPROVED', note: 'Medical certificate received', decidedBy: petra, created: at(day(-3), 6, 40) },
    { id: nid('abs'), user: t2Emp[1], type: 'VACATION', from: 14, to: 18, status: 'REQUESTED', note: 'Autumn holidays', decidedBy: null, created: at(day(-2), 12) },
  ];
  const absent = (u: UserRow, off: number) => absences.some((a) => a.user.id === u.id && off >= a.from && off <= a.to);

  // ───────────────────────────── time entries
  type TE = Prisma.TimeEntryCreateManyInput;
  const entries: TE[] = [];
  const jobWork = new Map<string, number>();
  const hoursOf = (s: Date, e: Date | null) => (e ? (e.getTime() - s.getTime()) / 3600000 : RUN_H);
  let correctionEntry: TE | null = null;
  let approvedCorrection: { entry: TE; oldEnd: Date } | null = null;
  const dmitriOff = [-6, -5, -4].find((o) => isWorkDay(o) && jobOf(0, o))!;

  for (const job of jobs) {
    if (job.off > 0) continue;
    const team = members(job.team).filter((u) => !absent(u, job.off));
    const proj = projects[job.proj];
    const first = job.positions[0].spId;
    const last = job.positions[job.positions.length - 1].spId;
    type Blk = { type: TE['type']; s: [number, number]; e: [number, number] | null; sp?: string };
    let blocks: Blk[];
    if (job.off === 0) {
      const t1 = job.team === 0;
      blocks = t1
        ? [{ type: 'PREPARATION', s: [7, 0], e: [7, 10] }, { type: 'LOADING', s: [7, 10], e: [7, 25] }, { type: 'TRAVEL', s: [7, 25], e: [7, 50] }, { type: 'WORK', s: [7, 50], e: null, sp: first }]
        : [{ type: 'PREPARATION', s: [7, 0], e: [7, 15] }, { type: 'LOADING', s: [7, 15], e: [7, 35] }, { type: 'TRAVEL', s: [7, 35], e: [8, 5] }, { type: 'WORK', s: [8, 5], e: null, sp: first }];
      if (job.team === 0 && jobs.filter((j) => j.team === 0 && j.off === 0)[0] !== job) continue; // only the first job has entries today
    } else {
      const extra = (job.off + job.team) % 4 === 0 ? { type: 'DISPOSAL_TRIP' as const, mins: 30 } : (job.off + job.team) % 5 === 0 ? { type: 'MATERIAL_COLLECTION' as const, mins: 25 } : null;
      const backStart: [number, number] = extra ? [16, extra.mins === 30 ? 15 : 10] : [15, 45];
      blocks = [
        { type: 'PREPARATION', s: [7, 0], e: [7, 15] }, { type: 'LOADING', s: [7, 15], e: [7, 35] }, { type: 'TRAVEL', s: [7, 35], e: [8, 5] },
        { type: 'WORK', s: [8, 5], e: [12, 0], sp: first }, { type: 'BREAK', s: [12, 0], e: [12, 30] }, { type: 'WORK', s: [12, 30], e: [15, 45], sp: last },
        ...(extra ? [{ type: extra.type, s: [15, 45] as [number, number], e: backStart }] : []),
        { type: 'TRAVEL', s: backStart, e: [backStart[0] + (backStart[1] + 30 >= 60 ? 1 : 0), (backStart[1] + 30) % 60] },
      ];
    }
    const status = job.off <= -8 ? 'APPROVED' : 'RECORDED';
    blocks.forEach((b, bi) => {
      const booking = `tb_${job.id}_${bi}`;
      for (const u of team) {
        const s = at(job.date, b.s[0], b.s[1]);
        let e = b.e ? at(job.date, b.e[0], b.e[1]) : null;
        const row: TE = {
          id: nid('te'), userId: u.id, jobId: job.id, projectId: proj.id, servicePositionId: b.type === 'WORK' ? b.sp! : null, type: b.type, productive: b.type === 'WORK',
          start: s, end: e, source: 'TEAM', status, teamBookingId: booking, note: null,
          lat: u.locationConsent && b.type === 'WORK' ? proj.lat : null, lng: u.locationConsent && b.type === 'WORK' ? proj.lng : null,
        };
        if (u.id === lukas.id && job.off === -1 && b.type === 'WORK' && bi === 5) {
          row.status = 'CORRECTION_PENDING';
          correctionEntry = row;
        }
        if (u.id === dmitri.id && job.off === dmitriOff && b.type === 'WORK' && bi === 5) {
          const oldEnd = e!;
          e = at(job.date, 16, 0);
          row.end = e;
          row.source = 'CORRECTION';
          row.status = 'APPROVED';
          row.note = 'Corrected by Team Leader: loading of the green waste took until 16:00';
          approvedCorrection = { entry: row, oldEnd };
        }
        entries.push(row);
        if (b.type === 'WORK') jobWork.set(job.id, (jobWork.get(job.id) ?? 0) + hoursOf(s, e));
      }
    });
  }

  // ───────────────────────────── plan hours calibration (target: Meyer LIKELY, courtyard EXCEEDED, rest OK)
  const actualBy = new Map<string, number>();
  for (const e of entries) {
    if (e.type === 'BREAK' || !e.projectId) continue;
    actualBy.set(e.projectId, (actualBy.get(e.projectId) ?? 0) + hoursOf(e.start as Date, e.end as Date | null));
  }
  const remainingBy = new Map<string, number>();
  for (const j of jobs) if (j.status === 'SCHEDULED') remainingBy.set(projects[j.proj].id, (remainingBy.get(projects[j.proj].id) ?? 0) + j.plannedHours);
  for (const p of projects) {
    const forecast = (actualBy.get(p.id) ?? 0) + (remainingBy.get(p.id) ?? 0);
    const total = Math.max(40, Math.round(forecast / p.ratio));
    const wsum = p.positionRows.reduce((s, r) => s + r.hrs, 0);
    let acc = 0;
    p.positionRows.forEach((r, i) => {
      r.hrs = i === p.positionRows.length - 1 ? r2(total - acc) : Math.round(((r.hrs / wsum) * total) * 2) / 2;
      acc += r.hrs;
    });
    (p as { plannedTotal?: number }).plannedTotal = total;
  }

  // ───────────────────────────── write projects, positions, jobs
  const lastJobOff = (proj: number) => Math.max(...jobs.filter((j) => j.proj === proj).map((j) => j.off), -99);
  void lastJobOff;
  await prisma.project.createMany({
    data: projects.map((p) => ({
      id: p.id, erpNumber: p.erpNumber, name: p.name, customerId: customers[p.cust].id, address: p.address, city: p.city, lat: p.lat, lng: p.lng, description: p.desc, status: p.status,
      startDate: day(p.start), endDate: day(p.end), plannedHours: (p as { plannedTotal?: number }).plannedTotal!,
      ...(p.status === 'COMPLETED'
        ? { acceptedAt: at(day(-6), 14, 0), acceptedBy: 'Hans Schröder', acceptanceSignature: SIGNATURE_PNG_DATA_URL, acceptanceRemarks: 'Very satisfied. Please send the final invoice to the address on file.' }
        : {}),
    })),
  });
  await prisma.servicePosition.createMany({
    data: projects.flatMap((p) => p.positionRows.map((r) => ({ id: r.id, projectId: p.id, posNo: r.posNo, title: r.title, unit: r.unit, plannedQty: r.qty, completedQty: 0, plannedHours: r.hrs }))),
  });
  await prisma.job.createMany({
    data: jobs.map((j) => ({
      id: j.id, projectId: projects[j.proj].id, teamId: teams[j.team].id, date: j.date, startTime: j.startTime, plannedHours: j.plannedHours, status: j.status,
      customerRequirements: j.custReq, specialInstructions: j.special, changedAt: j.changedAt, changeNote: j.changeNote,
    })),
  });
  await prisma.jobPosition.createMany({ data: jobs.flatMap((j) => j.positions.map((p) => ({ id: p.id, jobId: j.id, servicePositionId: p.spId, plannedQty: p.qty, plannedHours: p.hours }))) });

  // project requirements, equipment needs, checklist templates
  await prisma.projectMaterialRequirement.createMany({ data: projects.flatMap((p) => p.mats.map(([mi, qty]) => ({ id: nid('pmr'), projectId: p.id, materialId: materials[mi].id, plannedQty: qty }))) });
  await prisma.projectEquipmentRequirement.createMany({
    data: [
      { id: nid('per'), projectId: projects[0].id, equipmentId: eq('KX019').id, date: day(0) },
      { id: nid('per'), projectId: projects[0].id, equipmentId: eq('VP1550').id, date: day(0) },
      { id: nid('per'), projectId: projects[1].id, equipmentId: eq('Laser level').id, date: day(0) },
      { id: nid('per'), projectId: projects[2].id, equipmentId: eq('BW 80').id, date: day(0) },
      { id: nid('per'), projectId: projects[2].id, equipmentId: eq('TS 420').id, date: day(1) },
    ],
  });
  type Tpl = { id: string; category: string; name: string; quantity: number; unit: string };
  const tpl = new Map<number, Tpl[]>();
  const tplRows: Prisma.ChecklistTemplateItemCreateManyInput[] = [];
  for (const p of projects) {
    const items = KITS[p.kit].map((s) => {
      const [category, name, q, unit] = s.split('|');
      return { id: nid('cti'), category, name, quantity: Number(q), unit };
    });
    tpl.set(p.idx, items);
    for (const it of items) tplRows.push({ id: it.id, projectId: p.id, category: it.category as 'MATERIAL', name: it.name, quantity: it.quantity, unit: it.unit });
  }
  await prisma.checklistTemplateItem.createMany({ data: tplRows });

  // ───────────────────────────── attachments (files in uploads/seed)
  const attRows: Prisma.AttachmentCreateManyInput[] = [];
  for (const p of projects) {
    const slug = slugify(p.name).slice(0, 40);
    const dims = [[12 + (p.idx % 5) * 2, 8 + (p.idx % 3) * 2]][0];
    const upBy = p.idx % 2 ? petra.id : anna.id;
    attRows.push(
      { id: nid('att'), kind: 'SITE_PHOTO', name: `Site photo 1 – ${p.name}`, url: assets.write(`${slug}-site-1.svg`, siteSvg(p.name, 'Site photo', 0)), mime: 'image/svg+xml', projectId: p.id, uploadedById: upBy, createdAt: at(day(p.start), 9) },
      { id: nid('att'), kind: 'SITE_PHOTO', name: `Site photo 2 – ${p.name}`, url: assets.write(`${slug}-site-2.svg`, siteSvg(p.name, 'Site photo', 1)), mime: 'image/svg+xml', projectId: p.id, uploadedById: upBy, createdAt: at(day(p.start), 9, 5) },
      { id: nid('att'), kind: 'DRAWING', name: `Construction drawing – ${p.name}`, url: assets.write(`${slug}-drawing.svg`, drawingSvg(p.name, dims[0], dims[1])), mime: 'image/svg+xml', projectId: p.id, uploadedById: petra.id, createdAt: at(day(p.start), 8, 30) },
      { id: nid('att'), kind: 'DOCUMENT', name: `Bill of quantities – ${p.name}.txt`, url: assets.write(`${slug}-bill-of-quantities.txt`, billOfQuantities(p.name, p.positionRows)), mime: 'text/plain', projectId: p.id, uploadedById: petra.id, createdAt: at(day(p.start), 8, 20) },
    );
  }

  // ───────────────────────────── checklists
  const checklistRows: Prisma.ChecklistCreateManyInput[] = [];
  const entryRows: Prisma.ChecklistEntryCreateManyInput[] = [];
  let missing: { name: string; job: Job; team: number } | null = null;
  const missingOff = [-4, -5, -6, -7].find((o) => jobOf(1, o))!;
  for (let t = 0; t < 7; t++) {
    for (let off = -10; off <= 0; off++) {
      if (t === 0 && off === 0) continue; // generated live by the Team Leader
      const job = jobOf(t, off);
      if (!job) continue;
      const cid = nid('chk');
      checklistRows.push({ id: cid, teamId: teams[t].id, date: job.date, status: 'CONFIRMED', confirmedById: leaderOf(t).id, confirmedAt: at(job.date, 6, 40 + t) });
      const items = (tpl.get(job.proj) ?? []).slice(0, 8);
      let markedMissing = false;
      for (const it of items) {
        const miss = t === 1 && off === missingOff && !markedMissing && it.category === 'TOOL';
        if (miss) {
          markedMissing = true;
          missing = { name: it.name, job, team: t };
        }
        entryRows.push({ id: nid('cke'), checklistId: cid, jobId: job.id, category: it.category as 'TOOL', name: it.name, quantity: it.quantity, unit: it.unit, status: miss ? 'MISSING' : 'AVAILABLE', note: miss ? 'Not in the depot — borrowed by Team 5' : null });
      }
    }
  }
  await prisma.checklist.createMany({ data: checklistRows });
  await prisma.checklistEntry.createMany({ data: entryRows });

  // ───────────────────────────── time entries / corrections / absences
  await prisma.timeEntry.createMany({ data: entries });
  const corr: Prisma.TimeCorrectionCreateManyInput[] = [];
  const audits: Prisma.AuditLogCreateManyInput[] = [];
  const ce = correctionEntry as TE | null;
  if (ce) {
    corr.push({ id: nid('tc'), timeEntryId: ce.id!, requestedById: lukas.id, newStart: ce.start as Date, newEnd: at(day(-1), 16, 30), reason: 'Forgot to clock out — we worked until 16:30', status: 'REQUESTED', createdAt: at(day(-1), 16, 45) });
  }
  const ac = approvedCorrection as { entry: TE; oldEnd: Date } | null;
  if (ac) {
    const cid = nid('tc');
    corr.push({ id: cid, timeEntryId: ac.entry.id!, requestedById: dmitri.id, newStart: ac.entry.start as Date, newEnd: ac.entry.end as Date, reason: 'Loading the green waste took until 16:00', status: 'APPROVED', decidedById: anna.id, decidedAt: at(day(dmitriOff + 1), 7, 30), createdAt: at(day(dmitriOff), 16, 20) });
    audits.push({ id: nid('aud'), actorId: anna.id, entity: 'TimeEntry', entityId: ac.entry.id!, action: 'CORRECTION_APPROVED', before: { start: ac.entry.start, end: ac.oldEnd }, after: { start: ac.entry.start, end: ac.entry.end }, source: 'USER', createdAt: at(day(dmitriOff + 1), 7, 30) });
  }
  await prisma.timeCorrection.createMany({ data: corr });
  await prisma.absence.createMany({
    data: absences.map((a) => ({ id: a.id, userId: a.user.id, type: a.type, from: day(a.from), to: day(a.to), note: a.note, status: a.status, decidedById: a.decidedBy?.id ?? null, createdAt: a.created })),
  });

  // ───────────────────────────── work reports
  const reps: Prisma.WorkReportCreateManyInput[] = [];
  const lines: Prisma.WorkReportLineCreateManyInput[] = [];
  const usages: Prisma.MaterialUsageCreateManyInput[] = [];
  const machines: Prisma.MachineUsageCreateManyInput[] = [];
  const completed = new Map<string, number>();
  const COMMENTS = ['Work progressed as planned, no problems.', 'Weather was dry, base layer compacted in two passes.', 'Customer inspected the result and was satisfied.', 'Delivery arrived late, work started 30 minutes later.', 'Section finished and area cleaned up.'];
  const SITE = ['Dry, firm ground', 'Light rain in the morning, ground soft', 'Dry, access good', 'Clay soil, slightly wet'];
  type Rep = { id: string; number: string; job: Job; status: 'APPROVED' | 'SUBMITTED' | 'RETURNED' };
  const repPlan: Rep[] = [];
  jobs
    .filter((j) => j.off < 0)
    .forEach((j, i) => {
      if (j.off <= -3) {
        if (j.team !== 0 && (i * 7) % 9 === 0) return;
        repPlan.push({ id: nid('wr'), number: '', job: j, status: 'APPROVED' });
      } else if (j.off === -2 && j.team === 1) repPlan.push({ id: nid('wr'), number: '', job: j, status: 'RETURNED' });
      else if (j.off === -1 && (j.team === 0 || j.team === 3)) repPlan.push({ id: nid('wr'), number: '', job: j, status: 'SUBMITTED' });
    });
  repPlan.sort((a, b) => a.job.date.getTime() - b.job.date.getTime() || a.job.team - b.job.team);
  repPlan.forEach((r, i) => {
    r.number = `WR-${year}-${String(i + 1).padStart(4, '0')}`;
    const j = r.job;
    const p = projects[j.proj];
    const work = r2(jobWork.get(j.id) ?? j.plannedHours * 0.9);
    const leader = leaderOf(j.team);
    const factor = r.status === 'APPROVED' ? 0.9 + ((i * 3) % 10) / 100 : 0.95;
    j.positions.forEach((jp, k) => {
      const qty = r1(jp.qty * factor);
      const hrs = k === j.positions.length - 1 ? r2(work - r2((work * jp.hours) / j.plannedHours) * k) : r2((work * jp.hours) / j.plannedHours);
      lines.push({ id: nid('wrl'), reportId: r.id, servicePositionId: jp.spId, quantity: qty, hours: Math.max(0, hrs) });
      if (r.status === 'APPROVED') completed.set(jp.spId, r2((completed.get(jp.spId) ?? 0) + qty));
    });
    for (const [mi, qty] of p.mats.slice(0, 1 + (i % 2))) usages.push({ id: nid('mu'), reportId: r.id, projectId: p.id, materialId: materials[mi].id, quantity: r1(qty * 0.08), kind: 'CONSUMED' });
    const machine = equipment.find((e) => e.team === j.team && e.kind === 'MACHINE' && e.status !== 'DEFECTIVE');
    if (machine) machines.push({ id: nid('mau'), reportId: r.id, equipmentId: machine.id, hours: r1(3 + (i % 4)) });
    const customer = customers[p.cust];
    const signed = at(j.date, 16, 10);
    const base: Prisma.WorkReportCreateManyInput = {
      id: r.id, number: r.number, jobId: j.id, projectId: p.id, teamId: teams[j.team].id, submittedById: leader.id, date: j.date, status: r.status, actualHours: work,
      comments: pick(COMMENTS, i), siteConditions: pick(SITE, i + 1), progressPercent: Math.min(95, 8 + (i * 7) % 60), customerName: j.team === 0 && r.status === 'SUBMITTED' ? 'Mr. Meyer' : customer.contact,
      signatureDataUrl: SIGNATURE_PNG_DATA_URL, signedAt: signed, submittedAt: at(j.date, 16, 20 + (i % 15)), createdAt: at(j.date, 16, 5),
      wasteQty: i % 3 === 0 ? r1(1.5 + (i % 4)) : null, wasteUnit: i % 3 === 0 ? 'm³' : null, disposalNote: i % 3 === 0 ? 'Green waste taken to Entsorgungszentrum, weighing slip attached.' : null,
    };
    if (r.status === 'APPROVED') {
      const rev = i % 2 ? claudia : petra;
      const approvedAt = at(day(j.off + 1), 9, 10 + (i % 40));
      Object.assign(base, { reviewerId: rev.id, approvedAt, erpTransferredAt: new Date(approvedAt.getTime() + 3 * 60000), pdfUrl: null });
      audits.push({ id: nid('aud'), actorId: rev.id, entity: 'WorkReport', entityId: r.id, action: 'APPROVED', before: { status: 'SUBMITTED' }, after: { status: 'APPROVED' }, source: 'USER', createdAt: approvedAt });
    } else if (r.status === 'RETURNED') {
      Object.assign(base, { reviewerId: petra.id, reviewNote: 'Please add the disposal documentation for the green waste.', wasteQty: 2.5, wasteUnit: 'm³', disposalNote: null });
    } else if (j.team === 0) {
      Object.assign(base, { comments: 'Edge stones set along the north side, base layer for the terrace started. Heavy clay and an old concrete foundation found — see change-order request.', progressPercent: 35, incompleteWork: 'Terrace base layer not finished' });
    }
    reps.push(base);
  });
  await prisma.workReport.createMany({ data: reps });
  await prisma.workReportLine.createMany({ data: lines });
  await prisma.materialUsage.createMany({ data: usages });
  await prisma.machineUsage.createMany({ data: machines });
  for (const [spId, qty] of completed) await prisma.servicePosition.update({ where: { id: spId }, data: { completedQty: qty } });
  const t1Report = repPlan.find((r) => r.job === t1Yesterday)!;
  attRows.push(
    { id: nid('att'), kind: 'REPORT_PHOTO_BEFORE', name: 'Before – terrace area', url: assets.write('report-t1-before.svg', siteSvg(projects[0].name, 'Before', 1)), mime: 'image/svg+xml', workReportId: t1Report.id, jobId: t1Yesterday.id, uploadedById: anna.id, createdAt: at(day(-1), 8, 10) },
    { id: nid('att'), kind: 'REPORT_PHOTO_AFTER', name: 'After – edge stones set', url: assets.write('report-t1-after.svg', siteSvg(projects[0].name, 'After', 0)), mime: 'image/svg+xml', workReportId: t1Report.id, jobId: t1Yesterday.id, uploadedById: anna.id, createdAt: at(day(-1), 15, 50) },
  );

  // ───────────────────────────── material requests & tasks
  const chipMat = materials[M.chip];
  const mrs = [
    { id: nid('mr'), number: `MR-${year}-0001`, project: projects[4 + 1], by: leaderOf(4), status: 'DELIVERED' as const, urgent: false, note: 'Bark mulch for the playground beds', ref: 'PR-24790', at: at(day(-5), 8, 15), items: [[M.mulch, 6]] as [number, number][] },
    { id: nid('mr'), number: `MR-${year}-0002`, project: projects[3], by: leaderOf(2), status: 'ORDERED' as const, urgent: false, note: 'Road salt running low, refill before the frost period', ref: 'PR-24817', at: at(day(-2), 8, 40), items: [[M.salt, 4]] as [number, number][] },
    { id: nid('mr'), number: `MR-${year}-0003`, project: projects[0], by: lukas, status: 'REQUESTED' as const, urgent: true, note: 'Need 2 t additional chippings 2/5 for the path base', ref: null, at: at(day(0), 7, 5), items: [[M.chip, 2]] as [number, number][] },
  ];
  await prisma.materialRequest.createMany({ data: mrs.map((m) => ({ id: m.id, number: m.number, projectId: m.project.id, requestedById: m.by.id, status: m.status, urgent: m.urgent, isAdditional: m.urgent, note: m.note, erpPurchaseRef: m.ref, createdAt: m.at })) });
  await prisma.materialRequestItem.createMany({ data: mrs.flatMap((m) => m.items.map(([mi, q]) => ({ id: nid('mri'), requestId: m.id, materialId: materials[mi].id, quantity: q }))) });
  void chipMat;

  // additional work (change-order requests)
  const t6job = jobOf(5, -6) ?? jobOf(5, -7);
  const t4job = jobOf(3, -4) ?? jobOf(3, -5);
  const aws = [
    { id: nid('aw'), number: `CO-${year}-0001`, project: projects[6], job: t6job, by: leaderOf(5), category: 'EXCAVATION' as const, description: 'Rock found in the foundation trench, additional breaking and removal necessary.', measurements: 'approx. 6.0 m x 0.8 m x 0.5 m', hours: 14, material: 'Container for approx. 2.4 m³ of rubble', status: 'SENT_TO_CUSTOMER' as const, quote: 'ANG-2026-0442', note: 'Quote sent to Dr. Albrecht by email', at: at(day(-6), 15, 30), decided: null as Date | null, approvedBy: null as string | null },
    { id: nid('aw'), number: `CO-${year}-0002`, project: projects[4], job: t4job, by: leaderOf(3), category: 'CUSTOMER_CHANGE' as const, description: 'Customer wants the hedge extended by 6 m along the northern boundary.', measurements: '6 m additional hedge', hours: 8, material: '12 hornbeam plants, 0.5 m³ bark mulch', status: 'CUSTOMER_APPROVED' as const, quote: 'ANG-2026-0451', note: 'Customer signed the quote on site', at: at(day(-4), 14, 10), decided: at(day(-2), 11, 15), approvedBy: 'Mehmet Kaya' },
    { id: nid('aw'), number: `CO-${year}-0003`, project: projects[0], job: t1Yesterday, by: anna, category: 'SOIL_CONDITIONS' as const, description: 'Heavy clay and old concrete foundation found under the planned terrace', measurements: 'approx. 4.0 m x 2.5 m x 0.4 m', hours: 10, material: 'Container for approx. 4 m³ of concrete rubble', status: 'REPORTED' as const, quote: null, note: null, at: at(day(-1), 14, 20), decided: null, approvedBy: null },
  ];
  await prisma.additionalWork.createMany({
    data: aws.map((a) => ({
      id: a.id, number: a.number, projectId: a.project.id, jobId: a.job?.id ?? null, reportedById: a.by.id, category: a.category, description: a.description, measurements: a.measurements, estimatedHours: a.hours,
      estimatedMaterial: a.material, status: a.status, officeNote: a.note, erpQuoteRef: a.quote, customerApprovedBy: a.approvedBy, customerSignature: a.approvedBy ? SIGNATURE_PNG_DATA_URL : null, customerDecisionAt: a.decided, createdAt: a.at,
    })),
  });
  attRows.push({ id: nid('att'), kind: 'ADDITIONAL_WORK_PHOTO', name: 'Concrete foundation under terrace', url: assets.write('co-meyer-foundation.svg', siteSvg(projects[0].name, 'Additional work: old concrete foundation', 1)), mime: 'image/svg+xml', additionalWorkId: aws[2].id, uploadedById: anna.id, createdAt: at(day(-1), 14, 18) });
  await prisma.attachment.createMany({ data: attRows });

  // defect
  const t3Member = members(2).find((u) => u.role === 'FIELD_EMPLOYEE' && u.id !== t3Emp[0].id) ?? leaderOf(2);
  const defectId = nid('def');
  await prisma.defectReport.create({
    data: { id: defectId, kind: 'DEFECTIVE_MACHINE', equipmentId: mowerT3.id, description: 'Ride-on mower does not start after refuelling, strong petrol smell and the blade deck vibrates.', reportedById: t3Member.id, status: 'OPEN', createdAt: at(day(-1), 15, 50) },
  });

  // tasks
  const ms = missing as { name: string; job: Job; team: number } | null;
  const overrunProj = projects[2];
  const taskRows: Prisma.TaskCreateManyInput[] = [
    { id: nid('task'), type: 'MISSING_ITEM', title: `Missing item: ${ms?.name ?? 'Rubber mallet'}`, description: `Loading checklist of ${teams[1].name}: item not available in the depot.`, projectId: projects[ms?.job.proj ?? 2].id, createdById: leaderOf(1).id, assigneeRole: 'OFFICE_STAFF', status: 'DONE', createdAt: at(day(missingOff), 6, 50) },
    { id: nid('task'), type: 'OVERRUN', title: `Planned working hours exceeded: ${overrunProj.name}`, description: 'The forecast (actual hours plus scheduled jobs) is above the planned working hours of the project. Please review the schedule or order additional hours.', projectId: overrunProj.id, assigneeRole: 'OPERATIONAL_MANAGER', status: 'OPEN', createdAt: at(day(0), 7, 20) },
    { id: nid('task'), type: 'DEFECT', title: `Defective machine: ${mowerT3.name}`, description: 'Reported by Team 3: mower does not start, blade deck vibrates. Repair or replacement needed.', createdById: t3Member.id, assigneeRole: 'OPERATIONAL_MANAGER', status: 'OPEN', createdAt: at(day(-1), 15, 52) },
    { id: nid('task'), type: 'MATERIAL_REQUEST', title: `Material request ${mrs[2].number} (urgent)`, description: mrs[2].note, projectId: projects[0].id, createdById: lukas.id, assigneeRole: 'OFFICE_STAFF', status: 'OPEN', createdAt: at(day(0), 7, 5) },
  ];
  await prisma.task.createMany({ data: taskRows });

  // ───────────────────────────── quality, issues
  const LABELS = ['Site clean and safe', 'Surfaces level and compacted', 'Edges and joints finished', 'Plants watered / lawn rolled', 'Drainage works', 'Waste removed and disposal documented'];
  const items = (bad?: number) => LABELS.map((label, i) => ({ label, ok: i !== bad, ...(i === bad ? { note: 'Joints not completely filled on the south edge' } : {}) }));
  await prisma.qualityCheck.createMany({
    data: [
      { id: nid('qc'), projectId: projects[10].id, checkedById: leaderOf(4).id, items: items(), passed: true, note: 'Internal check before acceptance', createdAt: at(day(-7), 15, 0) },
      { id: nid('qc'), projectId: projects[10].id, checkedById: markus.id, items: items(), passed: true, note: 'Spot check by the Operational Manager', createdAt: at(day(-6), 10, 30) },
      { id: nid('qc'), projectId: projects[2].id, checkedById: leaderOf(1).id, items: items(2), passed: false, note: 'Re-work of the joints required before the next section', createdAt: at(day(-3), 15, 40) },
    ],
  });
  await prisma.projectIssue.createMany({
    data: [
      { id: nid('iss'), projectId: projects[1].id, type: 'COMPLAINT', description: 'Customer reports uneven joints near the garage', status: 'OPEN', reportedById: anna.id, createdAt: at(day(-2), 16, 30) },
      { id: nid('iss'), projectId: projects[5].id, type: 'FOLLOW_UP', description: 'Re-seed bare patches near the sandbox in about two weeks', status: 'OPEN', reportedById: leaderOf(4).id, createdAt: at(day(-3), 15, 55) },
      { id: nid('iss'), projectId: projects[6].id, type: 'DEFECT', description: 'Drain outlet behind the wall was blocked by concrete residue', status: 'RESOLVED', reportedById: leaderOf(5).id, createdAt: at(day(-8), 14, 40) },
    ],
  });

  // ───────────────────────────── messages
  type Msg = { id: string; thread: string; sender: UserRow; body: string; lang: Lang; urgent: boolean; at: Date };
  const msgs: Msg[] = [];
  const reads: { messageId: string; userId: string; readAt: Date }[] = [];
  const team1Thread = nid('thr');
  const mk = (thread: string, sender: UserRow, body: string, when: Date, lang: Lang = 'EN', urgent = false) => {
    const m: Msg = { id: nid('msg'), thread, sender, body, lang, urgent, at: when };
    msgs.push(m);
    return m;
  };
  const t1People = members(0);
  const readBy = (m: Msg, who: UserRow[]) => who.forEach((u, k) => reads.push({ messageId: m.id, userId: u.id, readAt: new Date(m.at.getTime() + (k + 1) * 4 * 60000) }));
  const tm = [
    mk(team1Thread, anna, 'Good morning team, please check the trailer load before leaving. The natural stone slabs are on the pallet at gate 2.', at(day(-3), 7, 40)),
    mk(team1Thread, petra, 'Thanks Anna. Familie Meyer confirmed the gate code 4711. Please keep the gate closed because of the dog.', at(day(-3), 7, 55)),
    mk(team1Thread, dmitri, 'Мы закончили укладку бордюров.', at(day(-2), 16, 20), 'RU'),
    mk(team1Thread, anna, 'Great work, Dmitri. Edge stones are done, we continue with the base layer tomorrow.', at(day(-2), 16, 35)),
    mk(team1Thread, petra, 'Please send the signed work report today so we can invoice on time. The topsoil delivery is confirmed for Thursday.', at(day(-1), 15, 50)),
    mk(team1Thread, anna, 'Report is signed by Mr. Meyer and submitted. Jonas is sick today, so we were three people.', at(day(-1), 16, 5)),
    mk(team1Thread, petra, 'Schedule change: please start at Familie Meyer at 07:30 today, the customer has to leave at 9.', at(day(0), 6, 50), 'EN', true),
  ];
  tm.slice(0, 6).forEach((m, i) => readBy(m, [m.sender, ...t1People.filter((u) => u.id !== m.sender.id && !(u.id === jonas.id && i >= 4)), ...(m.sender.id === petra.id ? [] : [petra])]));
  reads.push({ messageId: tm[6].id, userId: petra.id, readAt: tm[6].at }, { messageId: tm[6].id, userId: anna.id, readAt: at(day(0), 6, 58) });

  const projThreads = [
    { id: nid('thr'), project: projects[0], title: `${projects[0].name} · project` },
    { id: nid('thr'), project: projects[2], title: `${projects[2].name} · project` },
    { id: nid('thr'), project: projects[1], title: `${projects[1].name} · project` },
  ];
  const pm = [
    mk(projThreads[0].id, petra, 'The customer asked for the terrace edge to follow the existing beech hedge line. See the updated drawing in the project documents.', at(day(-5), 9, 10)),
    mk(projThreads[0].id, anna, 'Understood, we will mark the line before excavating.', at(day(-5), 9, 40)),
    mk(projThreads[0].id, petra, 'The natural stone slabs were delivered yesterday, three pallets next to the garage.', at(day(-2), 8, 20)),
    mk(projThreads[1].id, markus, 'The courtyard paving is running tight on hours. Please report extra effort early.', at(day(-4), 10, 0)),
    mk(projThreads[1].id, leaderOf(1), 'Understood. The old asphalt was thicker than planned, I will send a change-order request.', at(day(-4), 10, 35)),
    mk(projThreads[1].id, petra, 'The work report was returned: the disposal documentation for the green waste is missing.', at(day(-2), 17, 10)),
    mk(projThreads[2].id, petra, 'Familie Hartmann would like a lighter joint colour. Please check the sample before filling the joints.', at(day(-3), 11, 5)),
    mk(projThreads[2].id, anna, 'We will bring two joint samples tomorrow.', at(day(-3), 11, 30)),
  ];
  pm.forEach((m, i) => {
    const who = [m.sender, petra, anna, markus].filter((u, k, a) => a.findIndex((x) => x.id === u.id) === k);
    if (i === pm.length - 3 || i === 2) readBy(m, [m.sender]);
    else readBy(m, who);
  });
  await prisma.messageThread.createMany({
    data: [
      { id: team1Thread, title: 'Team 1 · daily coordination', kind: 'TEAM', teamId: teams[0].id, createdAt: at(day(-3), 7, 30) },
      ...projThreads.map((t) => ({ id: t.id, title: t.title, kind: 'PROJECT' as const, projectId: t.project.id, customerId: customers[t.project.cust].id, createdAt: at(day(-5), 9, 0) })),
    ],
  });
  await prisma.message.createMany({ data: msgs.map((m) => ({ id: m.id, threadId: m.thread, senderId: m.sender.id, body: m.body, language: m.lang, urgent: m.urgent, createdAt: m.at })) });
  const seen = new Set<string>();
  await prisma.messageRead.createMany({ data: reads.filter((r) => (seen.has(r.messageId + r.userId) ? false : (seen.add(r.messageId + r.userId), true))) });

  // ───────────────────────────── notifications
  type N = [UserRow, string, string, string, string | null, boolean, boolean, Date]; // user, kind, title, body, link, urgent, read, when
  const nt: N[] = [
    [lukas, 'SCHEDULE_CHANGE', 'Schedule change today', 'Start at Familie Meyer moved from 08:00 to 07:30 by office.', `/app/jobs/${t1Today.id}`, true, false, at(day(0), 6, 50)],
    [lukas, 'MESSAGE', 'Urgent message in Team 1 · daily coordination', 'Petra Wagner: Schedule change: please start at Familie Meyer at 07:30 today…', '/app/messages', true, false, at(day(0), 6, 50)],
    [lukas, 'MATERIAL_REQUEST', `Material request ${mrs[2].number} received`, 'The office has your urgent request for chippings 2/5.', '/app/requests', false, true, at(day(0), 7, 6)],
    [lukas, 'TIME_CORRECTION', 'Time correction requested', 'Your correction for yesterday is waiting for Anna Schulz.', '/app/time', false, true, at(day(-1), 16, 46)],
    [lukas, 'CHANGE_ORDER', 'Change-order request reported', `${aws[2].number} for Garden redesign Familie Meyer was sent to the office.`, '/app/additional-work', false, true, at(day(-1), 14, 22)],
    [lukas, 'ABSENCE', 'Vacation request submitted', 'Your vacation request is waiting for approval.', '/app/absences', false, true, at(day(-1), 17, 6)],
    [lukas, 'WORK_REPORT_APPROVED', 'Work report approved', 'Your team work report from last week was approved and transferred to GrünERP.', '/app/reports', false, true, at(day(-3), 9, 30)],
    [anna, 'SCHEDULE_CHANGE', 'Schedule change today', 'Start at Familie Meyer moved from 08:00 to 07:30 by office.', `/app/jobs/${t1Today.id}`, true, true, at(day(0), 6, 50)],
    [anna, 'MESSAGE', 'Urgent message in Team 1 · daily coordination', 'Petra Wagner: Schedule change: please start at Familie Meyer at 07:30 today…', '/app/messages', true, true, at(day(0), 6, 50)],
    [anna, 'TIME_CORRECTION', 'Time correction request', 'Lukas Becker requested a correction: forgot to clock out — we worked until 16:30.', '/app/team/corrections', false, false, at(day(-1), 16, 46)],
    [anna, 'ABSENCE', 'Vacation request', 'Lukas Becker requested vacation in 3 weeks.', '/app/team/absences', false, false, at(day(-1), 17, 6)],
    [anna, 'WORK_REPORT_APPROVED', 'Work report approved', 'The office approved your work report.', '/app/reports', false, true, at(day(-3), 9, 30)],
    [anna, 'MATERIAL_REQUEST', `Material request ${mrs[2].number}`, 'Lukas Becker requested 2 t chippings 2/5 (urgent).', '/app/requests', true, false, at(day(0), 7, 6)],
    [anna, 'CHECKLIST_CONFIRMED', 'Loading checklist', 'Generate and confirm today’s loading checklist before departure.', '/app/checklist', false, false, at(day(0), 6, 30)],
    [petra, 'WORK_REPORT_SUBMITTED', 'Work report submitted', `${t1Report.number} · ${projects[0].name} is waiting for review.`, '/office/reports', false, false, at(day(-1), 16, 30)],
    [petra, 'WORK_REPORT_SUBMITTED', 'Work report submitted', `Team 4 · ${projects[4].name} is waiting for review.`, '/office/reports', false, false, at(day(-1), 16, 45)],
    [petra, 'MATERIAL_REQUEST', `Urgent material request ${mrs[2].number}`, 'Lukas Becker: Need 2 t additional chippings 2/5 for the path base.', '/office/requests', true, false, at(day(0), 7, 6)],
    [petra, 'CHANGE_ORDER', `Change-order request ${aws[2].number}`, 'Anna Schulz: heavy clay and old concrete foundation found under the planned terrace.', '/office/change-orders', false, false, at(day(-1), 14, 21)],
    [petra, 'TIME_CORRECTION', 'Time correction request', 'Lukas Becker requested a correction for yesterday.', '/office/time', false, false, at(day(-1), 16, 46)],
    [petra, 'ABSENCE', 'Absence request', 'Lukas Becker requested vacation (in 3 weeks).', '/office/absences', false, true, at(day(-1), 17, 6)],
    [petra, 'DEFECT', 'Defective machine reported', `${mowerT3.name} (Team 3)`, '/office/defects', false, true, at(day(-1), 15, 52)],
    [markus, 'OVERRUN', 'Planned working hours exceeded', `${overrunProj.name}: forecast is above the planned working hours.`, '/manager/planned-vs-actual', true, false, at(day(0), 7, 20)],
    [markus, 'DEFECT', 'Defective machine reported', `${mowerT3.name}: does not start, blade deck vibrates.`, '/manager/defects', false, false, at(day(-1), 15, 52)],
    [markus, 'PROJECT_ACCEPTED', 'Project accepted by customer', `${projects[10].name} was accepted and signed by the customer.`, '/manager/projects', false, true, at(day(-6), 14, 5)],
    [markus, 'CHANGE_ORDER', 'Customer approved change order', `${aws[1].number} was approved by Mehmet Kaya.`, '/manager/change-orders', false, true, at(day(-2), 11, 20)],
    [markus, 'TASK', 'Quality check failed', `${projects[2].name}: joints must be reworked.`, '/manager/quality', false, true, at(day(-3), 15, 45)],
    [markus, 'MATERIAL_REQUEST', `Material request ${mrs[1].number} ordered`, 'Road salt ordered under PR-24817.', '/manager/requests', false, true, at(day(-2), 9, 15)],
  ];
  // other Team 1 members also see the urgent schedule change unread
  for (const u of [dmitri, jonas]) nt.push([u, 'SCHEDULE_CHANGE', 'Schedule change today', 'Start at Familie Meyer moved from 08:00 to 07:30 by office.', `/app/jobs/${t1Today.id}`, true, false, at(day(0), 6, 50)]);
  await prisma.notification.createMany({
    data: nt.map(([u, kind, title, body, link, urgent, read, when]) => ({ id: nid('not'), userId: u.id, kind, title, body, link, urgent, readAt: read ? new Date(when.getTime() + 20 * 60000) : null, createdAt: when })),
  });

  // ───────────────────────────── AI interactions
  const ai: Prisma.AiInteractionCreateManyInput[] = [];
  const mrAction = { type: 'MATERIAL_REQUEST', summary: 'Request 2 t chippings 2/5 for Garden redesign Familie Meyer', payload: { projectId: projects[0].id, note: mrs[2].note, items: [{ materialId: chipMat.id, quantity: 2 }], urgent: true } };
  const aiDefs: [UserRow, string, string, string, string, object | null, 'NONE' | 'CONFIRMED' | 'CANCELLED', Date, number, 'TEXT' | 'VOICE'][] = [
    [lukas, 'Where do I have to go next?', 'NEXT_ASSIGNMENT', 'Your next assignment is Garden redesign Familie Meyer at Brockhagener Straße 42, start 07:30.', '', null, 'NONE', at(day(-3), 7, 20), 1, 'TEXT'],
    [anna, 'Which tools do we need today?', 'TOOLS_TODAY', 'You need 10 items today (tools, machinery and PPE). Open the loading checklist for details.', '', null, 'NONE', at(day(-2), 6, 35), 2, 'TEXT'],
    [lukas, 'Translate to German: we will be there in 20 minutes', 'TRANSLATE', 'Wir sind in 20 Minuten da.', '', null, 'NONE', at(day(-2), 12, 10), 1, 'TEXT'],
    [lukas, 'Machine problem: the plate compactor leaks oil', 'MACHINE_PROBLEM', 'I prepared a defect report for the Wacker Neuson vibratory plate. Confirm to send it to the Operational Manager.', '', { type: 'DEFECT_REPORT', summary: 'Plate compactor leaks oil', payload: { equipmentId: eq('VP1550').id, description: 'Leaking oil' } }, 'CANCELLED', at(day(-1), 10, 5), 2, 'VOICE'],
    [lukas, 'I need 2 t more chippings 2/5 for the path base, urgent', 'REQUEST_MATERIAL', 'I prepared a material request for 2 t chippings 2/5. Confirm to send it to the office.', '', mrAction, 'CONFIRMED', at(day(0), 6, 58), 3, 'VOICE'],
    [anna, 'How many hours were booked on the Meyer project?', 'TIME_TODAY', `The team has booked about ${Math.round(actualBy.get(projects[0].id) ?? 0)} hours on ${projects[0].name} so far.`, '', null, 'NONE', at(day(-1), 16, 50), 1, 'TEXT'],
  ];
  const aiIds: string[] = [];
  aiDefs.forEach(([u, input, intent, response, , action, status, when, cost, mode]) => {
    const id = nid('ai');
    aiIds.push(id);
    ai.push({ id, userId: u.id, input, inputMode: mode, intent, response, action: (action ?? undefined) as Prisma.InputJsonValue | undefined, actionStatus: status, tokens: 180 + cost * 140, costCents: cost, createdAt: when });
  });
  await prisma.aiInteraction.createMany({ data: ai });
  audits.push(
    { id: nid('aud'), actorId: lukas.id, entity: 'MaterialRequest', entityId: mrs[2].id, action: 'CREATED', before: Prisma.JsonNull, after: { number: mrs[2].number, note: mrs[2].note, urgent: true, interactionId: aiIds[4] }, source: 'AI', createdAt: at(day(0), 7, 5) },
    { id: nid('aud'), actorId: lukas.id, entity: 'AiInteraction', entityId: aiIds[4], action: 'ACTION_CONFIRMED', before: { actionStatus: 'PROPOSED' }, after: { actionStatus: 'CONFIRMED', type: 'MATERIAL_REQUEST' }, source: 'AI', createdAt: at(day(0), 7, 5) },
  );
  await prisma.auditLog.createMany({ data: audits });

  // ───────────────────────────── integration logs
  const ilog: [number, string, string, string | null, string, object][] = [
    [-6, 'GRUENERP', 'syncMasterData', null, 'OK', { employees: users.length, projects: projects.length, materials: materials.length }],
    [-5, 'GRUENERP', 'transferWorkReport', repPlan.find((r) => r.status === 'APPROVED')?.number ?? null, 'OK', { transferred: true }],
    [-4, 'GRUENERP', 'createPurchaseRequest', 'PR-24790', 'OK', { items: 1 }],
    [-4, 'OPENAI', 'classify', null, 'OK', { intent: 'TOOLS_TODAY', tokens: 210 }],
    [-3, 'GRUENERP', 'transferWorkReport', repPlan.filter((r) => r.status === 'APPROVED').at(-1)?.number ?? null, 'OK', { transferred: true }],
    [-3, 'PUSH', 'send', null, 'OK', { recipients: 4, title: 'Work report approved' }],
    [-3, 'OPENAI', 'translate', null, 'OK', { from: 'RU', to: 'EN', tokens: 95 }],
    [-2, 'GRUENERP', 'createPurchaseRequest', 'PR-24817', 'OK', { items: 1, material: 'MAT-1012' }],
    [-2, 'EMAIL', 'send', aws[1].number, 'OK', { to: 'm.kaya@t-online.de', subject: 'Quote ANG-2026-0451' }],
    [-2, 'GRUENERP', 'createQuote', 'ANG-2026-0451', 'OK', { change: aws[1].number }],
    [-1, 'PUSH', 'send', null, 'OK', { recipients: 1, title: 'Work report submitted' }],
    [-1, 'OPENAI', 'classify', null, 'OK', { intent: 'MACHINE_PROBLEM', tokens: 320 }],
    [-1, 'GRUENERP', 'syncMasterData', null, 'OK', { employees: users.length, projects: projects.length, materials: materials.length }],
    [0, 'PUSH', 'send', null, 'OK', { recipients: 4, title: 'Schedule change today', urgent: true }],
    [0, 'OPENAI', 'classify', null, 'OK', { intent: 'REQUEST_MATERIAL', tokens: 460 }],
    [0, 'GRUENERP', 'createPurchaseRequest', null, 'ERROR', { reason: 'Timeout, will be retried', request: mrs[2].number }],
  ];
  await prisma.integrationLog.createMany({ data: ilog.map(([off, system, operation, reference, status, payload], i) => ({ id: nid('il'), system, operation, reference, status, payload, createdAt: at(day(off), 8 + (i % 8), 10 + i * 3) })) });

  // ───────────────────────────── settings & counters
  const set = (key: string, value: Prisma.InputJsonValue) => prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  await set('demoAnchor', ymd(today()));
  await set('ai', { monthlyBudgetEur: 150, allowedActions: ['MATERIAL_REQUEST', 'OFFICE_TASK', 'WORK_REPORT_DRAFT', 'CHANGE_ORDER', 'DEFECT_REPORT', 'TIME_INSUFFICIENT'], model: 'GrünERP OpenAI integration (gpt-4.1-mini)' });
  await set('org', { locationTracking: true });
  await set(`counter:WR:${year}`, reps.length);
  await set(`counter:MR:${year}`, mrs.length);
  await set(`counter:CO:${year}`, aws.length);

  // ───────────────────────────── summary
  console.log('Seed complete');
  console.log(`  teams ${teams.length}, users ${users.length}, vehicles ${VEH.length}, equipment ${equipment.length}, materials ${materials.length}, customers ${customers.length}`);
  console.log(`  projects ${projects.length}, jobs ${jobs.length}, time entries ${entries.length}, work reports ${reps.length}, notifications ${nt.length}`);
  console.log(`  anchor ${ymd(today())}; demo logins (password demo1234): employee@, teamleader@, office@, manager@, admin@gruen-demo.de`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
