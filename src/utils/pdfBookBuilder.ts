import type {
  ChronicleChapter,
  ClanEvent,
  LineageInfo,
  Marriage,
  Member,
  ScholarshipAward,
} from '../types/genealogy';
import {
  classifyAllMembersKinship,
  matchesKinshipScope,
  type TimelineKinshipScope,
} from './statsAnalytics';
import { escapeHtml, formatVnd, SCHOLARSHIP_LEVEL_LABELS } from './v54Tools';

export interface GenealogyBookOptions {
  bookTitle: string;
  subtitle: string;
  motto: string;
  compilerCredit: string;
  editionLabel: string;
  includeChronicles: boolean;
  includeGenerationStats: boolean;
  includeMemberDirectory: boolean;
  includeEventsAndBurials: boolean;
  includeScholarships: boolean;
  branchFilter: string; // 'all' or specific branch
  maxGeneration?: number | 'all';
  kinshipScope?: TimelineKinshipScope;
}

export function buildGenealogyBookHtml(params: {
  options: GenealogyBookOptions;
  members: Member[];
  marriages?: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  chronicles: ChronicleChapter[];
  events: ClanEvent[];
  awards: ScholarshipAward[];
}): string {
  const { options, chronicles, events, awards, marriages = [], lineageMap = {} } = params;
  const kinshipMap = classifyAllMembersKinship(params.members, marriages, lineageMap);
  const scope: TimelineKinshipScope = options.kinshipScope ?? 'clan_family';

  const getBookGen = (m: Member): number => {
    const lin = lineageMap[m.id];
    if (lin?.effectiveDoi && lin.effectiveDoi > 0) return lin.effectiveDoi;
    if (lin?.maternalDoi && lin.maternalDoi > 0) return lin.maternalDoi;
    return m.generation > 0 ? m.generation : 0;
  };

  const activeMembers = params.members
    .filter((m) => !m.isDeleted)
    .filter((m) => {
      if (scope === 'all_records') return true;
      const k = kinshipMap[m.id];
      return k ? matchesKinshipScope(k.role, scope) : true;
    })
    .filter((m) => {
      if (options.branchFilter === 'all') return true;
      const k = kinshipMap[m.id];
      return m.branch === options.branchFilter || k?.safeBranchLabel === options.branchFilter;
    })
    .filter((m) => {
      if (options.maxGeneration === 'all' || !options.maxGeneration) return true;
      const g = getBookGen(m);
      return g === 0 || g <= options.maxGeneration;
    });

  const memberById = new Map<string, Member>();
  for (const m of params.members) memberById.set(m.id, m);

  const byGen = new Map<number, Member[]>();
  for (const m of activeMembers) {
    const g = getBookGen(m);
    const arr = byGen.get(g) ?? [];
    arr.push(m);
    byGen.set(g, arr);
  }
  const sortedGens = Array.from(byGen.keys()).sort((a, b) => {
    if (a === 0) return 1;
    if (b === 0) return -1;
    return a - b;
  });

  const livingCount = activeMembers.filter((m) => m.isLiving).length;
  const deceasedCount = activeMembers.length - livingCount;
  const datePrinted = new Date().toLocaleDateString('vi-VN');

  const tocItems: string[] = [];
  if (options.includeChronicles && chronicles.length > 0) tocItems.push('Phần I. Lời tựa & Sử tộc dòng họ');
  if (options.includeGenerationStats) tocItems.push('Phần II. Thống kê cơ cấu thế hệ');
  if (options.includeMemberDirectory) tocItems.push('Phần III. Phả hệ & Lý lịch thành viên theo từng Đời');
  if (options.includeEventsAndBurials) tocItems.push('Phần IV. Lịch Giỗ tổ & Danh mục Mộ phần');
  if (options.includeScholarships && awards.length > 0) tocItems.push('Phần V. Bảng vàng Khuyến học dòng họ');

  const chronicleHtml =
    options.includeChronicles && chronicles.length > 0
      ? `
      <section class="book-section page-break">
        <div class="section-kicker">PHẦN I</div>
        <h2 class="section-title">Lời tựa &amp; Sử tộc dòng họ</h2>
        ${[...chronicles]
          .sort((a, b) => a.order - b.order)
          .map(
            (ch) => `
          <article class="chronicle-chapter">
            <h3>${escapeHtml(ch.title)}</h3>
            ${ch.period ? `<p class="chapter-meta">${escapeHtml(ch.period)}</p>` : ''}
            <div class="chapter-body">${escapeHtml(ch.content)
              .split(/\n{2,}/)
              .map((p) => `<p>${p.replace(/\n/g, '<br/>')}</p>`)
              .join('')}</div>
          </article>
        `
          )
          .join('')}
      </section>`
      : '';

  const statsHtml = options.includeGenerationStats
    ? `
      <section class="book-section page-break">
        <div class="section-kicker">PHẦN II</div>
        <h2 class="section-title">Thống kê cơ cấu thế hệ</h2>
        <div class="kpi-grid">
          <div class="kpi-box"><div class="kpi-val">${activeMembers.length}</div><div class="kpi-lbl">Tổng hồ sơ ghi nhận</div></div>
          <div class="kpi-box"><div class="kpi-val">${livingCount}</div><div class="kpi-lbl">Còn sống</div></div>
          <div class="kpi-box"><div class="kpi-val">${deceasedCount}</div><div class="kpi-lbl">Đã khuất</div></div>
          <div class="kpi-box"><div class="kpi-val">${sortedGens.length}</div><div class="kpi-lbl">Số thế hệ</div></div>
        </div>
        <table class="archival-table">
          <thead>
            <tr>
              <th>Thế hệ</th>
              <th class="num">Tổng số</th>
              <th class="num">Nam</th>
              <th class="num">Nữ</th>
              <th class="num">Còn sống</th>
              <th class="num">Đã khuất</th>
            </tr>
          </thead>
          <tbody>
            ${sortedGens
              .map((g) => {
                const list = byGen.get(g) ?? [];
                const males = list.filter((m) => m.gender === 'male').length;
                const females = list.length - males;
                const liv = list.filter((m) => m.isLiving).length;
                return `
                    <tr>
                      <td><strong>${g === 0 ? 'Thông gia / Hệ ngoại liên kết' : `Đời thứ ${g}`}</strong></td>
                      <td class="num">${list.length}</td>
                      <td class="num">${males}</td>
                      <td class="num">${females}</td>
                      <td class="num">${liv}</td>
                      <td class="num">${list.length - liv}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </section>`
      : '';

  const directoryHtml = options.includeMemberDirectory
    ? `
      <section class="book-section page-break">
        <div class="section-kicker">PHẦN III</div>
        <h2 class="section-title">Phả hệ &amp; Lý lịch thành viên theo từng Đời</h2>
        ${sortedGens
          .map((g) => {
            const list = [...(byGen.get(g) ?? [])].sort(
              (a, b) => (a.birthYear ?? 9999) - (b.birthYear ?? 9999) || a.fullName.localeCompare(b.fullName, 'vi')
            );
            return `
              <div class="gen-block">
                <h3 class="gen-heading">${g === 0 ? 'Thông gia &amp; Hệ ngoại liên kết' : `Đời thứ ${g}`} <span class="gen-count">(${list.length} vị)</span></h3>
                <div class="member-list">
                  ${list
                    .map((m) => {
                      const kInfo = kinshipMap[m.id];
                      const father = m.fatherId ? memberById.get(m.fatherId) : undefined;
                      const mother = m.motherId ? memberById.get(m.motherId) : undefined;
                      const spouses = (m.spouseIds ?? [])
                        .map((sid) => memberById.get(sid)?.fullName)
                        .filter(Boolean);
                      const lifeSpan = m.isLiving
                        ? m.birthYear
                          ? `SN ${m.birthYear} · Còn sống`
                          : 'Còn sống'
                        : [
                            m.birthYear ? `SN ${m.birthYear}` : '',
                            m.deathYear ? `Mất ${m.deathYear}` : 'Đã khuất',
                            m.lunarMemorialDate ? `Giỗ ${m.lunarMemorialDate} ÂL` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ');
                      const roleMeta = [
                        m.gender === 'male' ? 'Nam' : 'Nữ',
                        kInfo?.safeDoiLabel,
                        kInfo?.safeBranchLabel,
                        kInfo?.isMarriedOutDaughter ? 'Nội tộc · Xuất giá' : '',
                        lifeSpan,
                      ]
                        .filter(Boolean)
                        .join(' · ');

                      return `
                        <div class="member-card">
                          <div class="member-top">
                            <strong>${escapeHtml(m.fullName)}</strong>
                            ${m.otherName ? `<span class="other-name">(${escapeHtml(m.otherName)})</span>` : ''}
                            <span class="member-id">${escapeHtml(m.id)}</span>
                          </div>
                          <div class="member-meta">
                            ${escapeHtml(roleMeta)}
                          </div>
                          ${
                            father || mother
                              ? `<div class="member-rel">Con của: ${escapeHtml(
                                  [father ? `Ông ${father.fullName}` : '', mother ? `Bà ${mother.fullName}` : '']
                                    .filter(Boolean)
                                    .join(' & ')
                                )}</div>`
                              : ''
                          }
                          ${
                            spouses.length > 0
                              ? `<div class="member-rel">Phối ngẫu: ${escapeHtml(spouses.join(', '))}</div>`
                              : ''
                          }
                          ${
                            m.burialPlace
                              ? `<div class="member-rel">An táng: ${escapeHtml(m.burialPlace)}</div>`
                              : ''
                          }
                          ${
                            m.biography
                              ? `<div class="member-bio">${escapeHtml(m.biography.slice(0, 320))}</div>`
                              : ''
                          }
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `;
          })
          .join('')}
      </section>`
    : '';

  const burialMembers = activeMembers
    .filter((m) => !m.isLiving && (m.lunarMemorialDate || m.burialPlace))
    .sort((a, b) => a.generation - b.generation || a.fullName.localeCompare(b.fullName, 'vi'));

  const eventsAndBurialsHtml = options.includeEventsAndBurials
    ? `
      <section class="book-section page-break">
        <div class="section-kicker">PHẦN IV</div>
        <h2 class="section-title">Lịch Giỗ tổ &amp; Danh mục Mộ phần</h2>
        ${
          events.length > 0
            ? `
          <h3 class="sub-heading">Sự kiện &amp; Lịch Giỗ dòng họ (${events.length})</h3>
          <table class="archival-table">
            <thead>
              <tr><th>Tên sự kiện / Ngày giỗ</th><th>Ngày diễn ra</th><th>Địa điểm</th></tr>
            </thead>
            <tbody>
              ${events
                .map(
                  (ev) => `
                <tr>
                  <td><strong>${escapeHtml(ev.title)}</strong></td>
                  <td>${escapeHtml(ev.lunarDate ? `${ev.lunarDate} (ÂL)` : ev.solarDate || `${ev.day}/${ev.month}`)}</td>
                  <td>${escapeHtml(ev.location || '—')}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>`
            : ''
        }
        ${
          burialMembers.length > 0
            ? `
          <h3 class="sub-heading">Danh mục Ngày giỗ &amp; Nơi an táng (${burialMembers.length})</h3>
          <table class="archival-table">
            <thead>
              <tr><th>Họ tên</th><th>Đời</th><th>Ngày giỗ ÂL</th><th>Nơi an táng</th></tr>
            </thead>
            <tbody>
              ${burialMembers
                .map(
                  (m) => `
                <tr>
                  <td><strong>${escapeHtml(m.fullName)}</strong></td>
                  <td class="num">${m.generation}</td>
                  <td>${escapeHtml(m.lunarMemorialDate || '—')}</td>
                  <td>${escapeHtml(m.burialPlace || '—')}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>`
            : ''
        }
      </section>`
    : '';

  const scholarshipsHtml =
    options.includeScholarships && awards.length > 0
      ? `
      <section class="book-section page-break">
        <div class="section-kicker">PHẦN V</div>
        <h2 class="section-title">Bảng vàng Khuyến học dòng họ</h2>
        <table class="archival-table">
          <thead>
            <tr><th>Năm</th><th>Họ tên con cháu</th><th>Cấp tuyên dương</th><th>Thành tích</th><th class="num">Mức thưởng</th></tr>
          </thead>
          <tbody>
            ${[...awards]
              .sort((a, b) => b.year - a.year)
              .map(
                (aw) => `
              <tr>
                <td class="num">${aw.year}</td>
                <td><strong>${escapeHtml(aw.studentName)}</strong></td>
                <td>${escapeHtml(SCHOLARSHIP_LEVEL_LABELS[aw.level])}</td>
                <td>${escapeHtml(aw.achievement)}</td>
                <td class="num">${escapeHtml(formatVnd(aw.rewardAmount))}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </section>`
      : '';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(options.bookTitle)}</title>
  <style>
    @page { size: A4 portrait; margin: 18mm 16mm 20mm 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Georgia', 'Times New Roman', serif;
      color: #1c1917;
      background: #ffffff;
      margin: 0;
      padding: 0;
      font-size: 10.5pt;
      line-height: 1.55;
    }
    .cover-page {
      min-height: 255mm;
      border: 2.5px double #065f46;
      padding: 24mm 18mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: center;
      background: #faf8f4;
    }
    .cover-seal {
      width: 68px;
      height: 68px;
      margin: 0 auto 14px;
      border: 2px solid #065f46;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20pt;
      font-weight: 700;
      color: #065f46;
    }
    .cover-kicker {
      font-family: sans-serif;
      font-size: 9pt;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: #065f46;
      margin-bottom: 12px;
    }
    .cover-title {
      font-size: 28pt;
      margin: 0 0 10px;
      color: #064e3b;
      letter-spacing: 0.04em;
    }
    .cover-subtitle {
      font-size: 13pt;
      color: #57534e;
      margin: 0 0 24px;
    }
    .cover-motto {
      font-style: italic;
      font-size: 12pt;
      color: #78350f;
      border-top: 1px solid #d6cebe;
      border-bottom: 1px solid #d6cebe;
      padding: 14px 20px;
      margin: 16px auto;
      max-width: 85%;
    }
    .cover-toc {
      text-align: left;
      margin: 24px auto;
      max-width: 82%;
      border-top: 1px solid #e7e2d8;
      padding-top: 14px;
    }
    .cover-toc h4 {
      font-family: sans-serif;
      font-size: 9pt;
      text-transform: uppercase;
      letter-spacing: 0.14em;
      color: #57534e;
      margin: 0 0 8px;
    }
    .cover-toc ul { margin: 0; padding-left: 18px; }
    .cover-toc li { margin-bottom: 5px; color: #292524; }
    .cover-footer {
      font-family: sans-serif;
      font-size: 9pt;
      color: #57534e;
      line-height: 1.7;
    }
    .page-break { page-break-before: always; }
    .section-kicker {
      font-family: sans-serif;
      font-size: 8.5pt;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: #065f46;
      font-weight: 700;
    }
    .section-title {
      font-size: 18pt;
      color: #064e3b;
      margin: 4px 0 14px;
      padding-bottom: 6px;
      border-bottom: 1.5px solid #065f46;
    }
    .sub-heading {
      font-size: 12.5pt;
      color: #1c1917;
      margin: 18px 0 8px;
    }
    .chronicle-chapter { margin-bottom: 20px; }
    .chronicle-chapter h3 { font-size: 13pt; color: #064e3b; margin: 0 0 4px; }
    .chapter-meta { font-family: sans-serif; font-size: 8.5pt; color: #78716c; margin: 0 0 8px; }
    .chapter-body p { margin: 0 0 8px; text-align: justify; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi-box {
      border: 1px solid #d6cebe;
      background: #faf8f4;
      padding: 10px;
      text-align: center;
    }
    .kpi-val { font-family: sans-serif; font-size: 16pt; font-weight: 700; color: #064e3b; }
    .kpi-lbl { font-family: sans-serif; font-size: 8pt; color: #57534e; margin-top: 2px; }
    .archival-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
      font-family: sans-serif;
      font-size: 9pt;
    }
    .archival-table th, .archival-table td {
      border: 1px solid #d6cebe;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    .archival-table th { background: #f5f2ea; color: #292524; font-weight: 600; }
    .archival-table td.num, .archival-table th.num { text-align: right; font-variant-numeric: tabular-nums; }
    .gen-block { margin-bottom: 18px; }
    .gen-heading {
      font-size: 13pt;
      color: #065f46;
      background: #f5f2ea;
      padding: 6px 10px;
      border-left: 3px solid #065f46;
      margin: 14px 0 10px;
    }
    .gen-count { font-family: sans-serif; font-size: 9pt; color: #57534e; font-weight: 400; }
    .member-list { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .member-card {
      border: 1px solid #e7e2d8;
      padding: 8px 10px;
      break-inside: avoid;
      background: #ffffff;
    }
    .member-top { font-size: 10pt; margin-bottom: 2px; }
    .other-name { font-style: italic; color: #57534e; font-size: 9pt; margin-left: 4px; }
    .member-id { float: right; font-family: monospace; font-size: 8pt; color: #78716c; }
    .member-meta { font-family: sans-serif; font-size: 8.5pt; color: #44403c; margin-bottom: 3px; }
    .member-rel { font-family: sans-serif; font-size: 8.5pt; color: #57534e; }
    .member-bio { font-size: 8.8pt; color: #44403c; margin-top: 4px; font-style: italic; }
  </style>
</head>
<body>
  <section class="cover-page">
    <div>
      <div class="cover-seal" aria-hidden="true" style="border:none;background:transparent;">
        <svg viewBox="0 0 64 64" width="64" height="64" xmlns="http://www.w3.org/2000/svg">
          <circle cx="32" cy="32" r="30" fill="#065039"/>
          <circle cx="32" cy="32" r="27" fill="none" stroke="#E5C574" stroke-width="1.6"/>
          <circle cx="32" cy="32" r="23.5" fill="none" stroke="#D1A64E" stroke-width="1.1"/>
          <path d="M32 39V21m0 9c-4-4-10-5-14-3m14 3c4-4 10-5 14-3m-14-1c-3-4-7-6-11-5m11 5c3-4 7-6 11-5" fill="none" stroke="#E8CA7E" stroke-width="2" stroke-linecap="round"/>
          <path d="M32 38c-4 4-4 10 0 14 4-4 4-10 0-14zm-4 12c-5-2-8-6-7-11 4 2 7 5 7 11zm8 0c5-2 8-6 7-11-4 2-7 5-7 11z" fill="#E8CA7E"/>
        </svg>
      </div>
      <div class="cover-kicker">TỘC PHẢ LƯU TRUYỀN CHÍNH THỨC</div>
      <h1 class="cover-title">${escapeHtml(options.bookTitle)}</h1>
      <p class="cover-subtitle">${escapeHtml(options.subtitle)}</p>
      <div class="cover-motto">“${escapeHtml(options.motto)}”</div>
    </div>

    <div class="cover-toc">
      <h4>Mục lục ấn phẩm</h4>
      <ul>
        ${tocItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
      </ul>
    </div>

    <div class="cover-footer">
      <div><strong>${escapeHtml(options.editionLabel)}</strong></div>
      <div>${escapeHtml(options.compilerCredit)}</div>
      <div>Xuất bản từ Hệ thống Gia phả số · Ngày ${escapeHtml(datePrinted)} · ${activeMembers.length} hồ sơ</div>
    </div>
  </section>

  ${chronicleHtml}
  ${statsHtml}
  ${directoryHtml}
  ${eventsAndBurialsHtml}
  ${scholarshipsHtml}
</body>
</html>`;
}
