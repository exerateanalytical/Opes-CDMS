import express from 'express';
import {and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../db/index.ts';
import {blogPosts, departments, documentTemplates, outboundMessages} from '../db/schema.ts';
import {ensurePlatformDefaultsSeeded} from './admin-platform-service.ts';
import {getLlmsTxtContent, getRobotsTxtContent} from './cpanel-ops-service.ts';
import {HOW_TO_GUIDES} from '../shared/how-to-guides.ts';
import {PUBLIC_FAQS} from '../shared/public-seo-data.ts';
import {
  FORM_LANGUAGES,
  expandMultilingualSearchTerms,
  translateClinicalText,
} from '../shared/form-languages.ts';
import {ALL_HREFLANG_LINKS, SEO_BY_LANG, getSeoForLang} from '../shared/seo-i18n.ts';

function xmlEscape(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function htmlEscape(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveOrigin(req: express.Request): string {
  const configured = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0]?.trim() || 'https';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0]?.trim() || 'localhost:3000';
  return `${proto}://${host}`;
}

export function createSeoAndPublicRouter(withSeed: express.RequestHandler): express.Router {
  const router = express.Router();

  // ── 1. robots.txt — explicit allow for Search + AI/GEO Answer Engines ──────
  router.get('/robots.txt', withSeed, async (req, res) => {
    const origin = resolveOrigin(req);
    try {
      const {content} = await getRobotsTxtContent(origin);
      res.type('text/plain; charset=utf-8').send(content);
    } catch {
      res.status(500).type('text/plain').send('Unable to generate robots.txt');
    }
  });

  // ── 1b. Human-Readable XSLT Stylesheet for XML Sitemaps ────────────────────
  router.get('/sitemap.xsl', (_req, res) => {
    const xsl = `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="2.0"
  xmlns:html="http://www.w3.org/TR/REC-html40"
  xmlns:sitemap="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html lang="en">
      <head>
        <title>XML Sitemap — OPES CDMS</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <style type="text/css">
          :root { --navy: #0B2545; --teal: #0D7A6E; --border: #E2E8F0; --text: #0F172A; --muted: #64748B; --surface: #F8FAFC; }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            padding: 32px 16px 64px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
            background: #FFFFFF;
            color: var(--text);
            -webkit-font-smoothing: antialiased;
          }
          .wrap { max-width: 1120px; margin: 0 auto; }
          .header {
            border-bottom: 2px solid var(--navy);
            padding-bottom: 20px;
            margin-bottom: 24px;
            display: flex;
            flex-wrap: wrap;
            align-items: flex-end;
            justify-content: space-between;
            gap: 16px;
          }
          .eyebrow {
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.14em;
            text-transform: uppercase;
            color: var(--teal);
            margin-bottom: 6px;
          }
          h1 {
            margin: 0;
            font-size: 28px;
            font-weight: 800;
            letter-spacing: -0.02em;
            color: var(--navy);
          }
          .lead {
            margin: 8px 0 0;
            font-size: 14px;
            line-height: 1.55;
            color: var(--muted);
            max-width: 680px;
          }
          .nav-links { display: flex; flex-wrap: wrap; gap: 10px; }
          .nav-links a {
            display: inline-flex;
            align-items: center;
            padding: 8px 14px;
            border: 1px solid var(--border);
            border-radius: 6px;
            background: #FFFFFF;
            color: var(--navy);
            text-decoration: none;
            font-size: 12px;
            font-weight: 600;
            white-space: nowrap;
          }
          .nav-links a:hover { border-color: var(--navy); background: var(--surface); }
          .nav-links a.primary { background: var(--navy); color: #FFFFFF; border-color: var(--navy); }
          .stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
            gap: 14px;
            margin-bottom: 22px;
          }
          .stat {
            border: 1px solid var(--border);
            border-radius: 8px;
            padding: 14px 18px;
            background: #FFFFFF;
          }
          .stat-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
          .stat-val { margin-top: 4px; font-size: 24px; font-weight: 800; color: var(--navy); font-variant-numeric: tabular-nums; }
          .table-card {
            border: 1px solid var(--border);
            border-radius: 8px;
            overflow-x: auto;
            background: #FFFFFF;
          }
          table { width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; }
          thead th {
            position: sticky;
            top: 0;
            background: var(--surface);
            color: var(--navy);
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            padding: 12px 16px;
            border-bottom: 1px solid var(--border);
            white-space: nowrap;
          }
          tbody td {
            padding: 11px 16px;
            border-bottom: 1px solid #F1F5F9;
            vertical-align: middle;
          }
          tbody tr:hover { background: #F8FAFC; }
          tbody tr:last-child td { border-bottom: none; }
          .idx { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: #94A3B8; width: 48px; }
          .url a { color: var(--navy); text-decoration: none; font-weight: 600; word-break: break-all; }
          .url a:hover { color: var(--teal); text-decoration: underline; }
          .alt-count { display: inline-block; margin-left: 8px; font-size: 11px; color: var(--muted); font-weight: 500; }
          .prio-wrap { display: flex; align-items: center; gap: 8px; font-family: ui-monospace, monospace; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--navy); font-weight: 600; }
          .prio-bar { width: 52px; height: 6px; border-radius: 999px; background: #E2E8F0; overflow: hidden; flex-shrink: 0; }
          .prio-fill { height: 100%; background: var(--teal); border-radius: 999px; }
          .freq { font-size: 12px; color: #475569; text-transform: capitalize; white-space: nowrap; }
          .date { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #475569; white-space: nowrap; font-variant-numeric: tabular-nums; }
          .footer {
            margin-top: 24px;
            padding-top: 16px;
            border-top: 1px solid var(--border);
            font-size: 12px;
            color: var(--muted);
            display: flex;
            flex-wrap: wrap;
            justify-content: space-between;
            gap: 8px;
          }
          @media (max-width: 640px) {
            body { padding: 20px 12px 48px; }
            h1 { font-size: 22px; }
            thead th, tbody td { padding: 9px 10px; font-size: 12px; }
            .prio-bar { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="wrap">
          <div class="header">
            <div>
              <div class="eyebrow">OPES CDMS · Search Engine Index</div>
              <h1>XML Sitemap</h1>
              <p class="lead">
                Machine-readable Sitemap Protocol 0.9 document automatically generated for Google, Bing, and AI discovery crawlers. All URLs are valid, canonical, and live-verified.
              </p>
            </div>
            <div class="nav-links">
              <a href="/" class="primary">← Back to Site</a>
              <a href="/certificates">Certificates</a>
              <a href="/directory">Clinical Forms</a>
              <a href="/sitemap-forms.xml">Forms Sitemap XML</a>
              <a href="/llms.txt">llms.txt</a>
            </div>
          </div>

          <div class="stats">
            <div class="stat">
              <div class="stat-label">Total Indexed URLs</div>
              <div class="stat-val"><xsl:value-of select="count(sitemap:urlset/sitemap:url)"/></div>
            </div>
            <div class="stat">
              <div class="stat-label">High-Priority (≥ 0.9)</div>
              <div class="stat-val"><xsl:value-of select="count(sitemap:urlset/sitemap:url[sitemap:priority &gt;= 0.9])"/></div>
            </div>
            <div class="stat">
              <div class="stat-label">Alternate Languages</div>
              <div class="stat-val"><xsl:value-of select="count(sitemap:urlset/sitemap:url[1]/xhtml:link[@rel='alternate' and @hreflang!='x-default'])"/></div>
            </div>
          </div>

          <div class="table-card">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>URL</th>
                  <th>Priority</th>
                  <th>Change Freq.</th>
                  <th>Last Modified</th>
                </tr>
              </thead>
              <tbody>
                <xsl:for-each select="sitemap:urlset/sitemap:url">
                  <tr>
                    <td class="idx"><xsl:value-of select="position()"/></td>
                    <td class="url">
                      <a href="{sitemap:loc}"><xsl:value-of select="sitemap:loc"/></a>
                      <xsl:if test="count(xhtml:link) &gt; 0">
                        <span class="alt-count">+<xsl:value-of select="count(xhtml:link)"/> hreflang</span>
                      </xsl:if>
                    </td>
                    <td>
                      <div class="prio-wrap">
                        <span><xsl:value-of select="sitemap:priority"/></span>
                        <div class="prio-bar">
                          <div class="prio-fill" style="width: {number(sitemap:priority) * 100}%"/>
                        </div>
                      </div>
                    </td>
                    <td class="freq"><xsl:value-of select="sitemap:changefreq"/></td>
                    <td class="date"><xsl:value-of select="sitemap:lastmod"/></td>
                  </tr>
                </xsl:for-each>
              </tbody>
            </table>
          </div>

          <div class="footer">
            <span>Generated dynamically in Sitemap Protocol 0.9 format · Valid XML for search engines</span>
            <span>Powered by OPES CDMS</span>
          </div>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>`;
    res.type('text/xsl; charset=utf-8').send(xsl);
  });

  const wantsHtmlSitemap = (req: express.Request): boolean => {
    if (String(req.query.format || '').toLowerCase() === 'xml') return false;
    const ua = String(req.headers['user-agent'] || '');
    if (/Googlebot|Bingbot|Slurp|DuckDuckBot|Baiduspider|YandexBot|Applebot|GPTBot|ClaudeBot|PerplexityBot|OAI-SearchBot|curl|Wget/i.test(ua)) {
      return false;
    }
    return String(req.headers.accept || '').includes('text/html');
  };

  interface StyledSitemapEntry {
    loc: string;
    pathLabel: string;
    category: string;
    priority: string;
    changefreq: string;
    lastmod: string;
    altCount?: number;
  }

  const htmlEsc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const renderStyledSitemapHtml = (opts: {
    title: string;
    eyebrow: string;
    subtitle: string;
    entries: StyledSitemapEntry[];
    rawXmlUrl: string;
    alternateSitemapHref: string;
    alternateSitemapLabel: string;
  }) => {
    const highPriorityCount = opts.entries.filter((e) => Number(e.priority) >= 0.9).length;
    const categories = Array.from(new Set(opts.entries.map((e) => e.category)));
    const rowsHtml = opts.entries
      .map((e, i) => {
        const pct = Math.max(0, Math.min(100, Math.round(Number(e.priority) * 100)));
        return `<tr data-cat="${htmlEsc(e.category)}" data-search="${htmlEsc((e.pathLabel + ' ' + e.loc + ' ' + e.category).toLowerCase())}">
          <td class="idx">${i + 1}</td>
          <td class="url">
            <a href="${htmlEsc(e.loc)}">${htmlEsc(e.pathLabel)}</a>
            ${e.altCount ? `<span class="meta-note">+${e.altCount} langs</span>` : ''}
          </td>
          <td class="cat">${htmlEsc(e.category)}</td>
          <td class="prio">
            <div class="prio-wrap">
              <span class="prio-num">${htmlEsc(e.priority)}</span>
              <span class="prio-bar"><span class="prio-fill" style="width:${pct}%"></span></span>
            </div>
          </td>
          <td class="freq">${htmlEsc(e.changefreq)}</td>
          <td class="date">${htmlEsc(e.lastmod)}</td>
        </tr>`;
      })
      .join('\n');

    const tabsHtml = ['All', ...categories]
      .map(
        (c, i) =>
          `<button type="button" class="tab${i === 0 ? ' active' : ''}" data-filter="${htmlEsc(c)}">${htmlEsc(c)}</button>`,
      )
      .join('');

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${htmlEsc(opts.title)} — OPES CDMS</title>
  <style>
    :root {
      --navy: #0B2545;
      --navy-hover: #133863;
      --teal: #0D7A6E;
      --border: #E2E8F0;
      --border-strong: #CBD5E1;
      --text: #0F172A;
      --muted: #64748B;
      --surface: #F8FAFC;
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #FFFFFF; color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; }
    .topbar { border-bottom: 1px solid var(--border); background: #FFFFFF; position: sticky; top: 0; z-index: 20; }
    .topbar-inner { max-width: 1200px; margin: 0 auto; padding: 14px 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .brand { display: inline-flex; align-items: center; gap: 10px; text-decoration: none; color: var(--navy); font-weight: 800; font-size: 15px; letter-spacing: -0.01em; }
    .brand-dot { width: 10px; height: 10px; border-radius: 3px; background: var(--teal); display: inline-block; }
    .nav { display: flex; flex-wrap: wrap; gap: 8px; }
    .btn { display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px; border: 1px solid var(--border-strong); border-radius: 6px; background: #FFFFFF; color: var(--navy); text-decoration: none; font-size: 12px; font-weight: 600; white-space: nowrap; cursor: pointer; }
    .btn:hover { background: var(--surface); border-color: var(--navy); }
    .btn-primary { background: var(--navy); color: #FFFFFF; border-color: var(--navy); }
    .btn-primary:hover { background: var(--navy-hover); }
    .wrap { max-width: 1200px; margin: 0 auto; padding: 32px 20px 64px; }
    .hero { padding-bottom: 24px; border-bottom: 2px solid var(--navy); margin-bottom: 24px; }
    .eyebrow { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--teal); margin-bottom: 6px; }
    h1 { margin: 0; font-size: clamp(24px, 3vw, 34px); font-weight: 800; letter-spacing: -0.025em; color: var(--navy); }
    .lead { margin: 8px 0 0; font-size: 14px; line-height: 1.6; color: var(--muted); max-width: 760px; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; margin-bottom: 22px; }
    .stat { border: 1px solid var(--border); border-radius: 8px; padding: 16px 18px; background: #FFFFFF; }
    .stat-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
    .stat-val { margin-top: 4px; font-size: 26px; font-weight: 800; color: var(--navy); font-variant-numeric: tabular-nums; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
    .tabs { display: flex; flex-wrap: wrap; gap: 6px; }
    .tab { padding: 7px 12px; border: 1px solid var(--border); border-radius: 6px; background: #FFFFFF; color: #334155; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .tab:hover { border-color: var(--navy); color: var(--navy); }
    .tab.active { background: var(--navy); color: #FFFFFF; border-color: var(--navy); }
    .search { width: 100%; max-width: 320px; padding: 8px 12px; border: 1px solid var(--border-strong); border-radius: 6px; font-size: 13px; color: var(--text); outline: none; }
    .search:focus { border-color: var(--navy); }
    .count-line { font-size: 12px; color: var(--muted); margin-bottom: 10px; font-variant-numeric: tabular-nums; }
    .table-card { border: 1px solid var(--border); border-radius: 8px; overflow-x: auto; background: #FFFFFF; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; }
    thead th { background: var(--surface); color: var(--navy); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; padding: 12px 16px; border-bottom: 1px solid var(--border); white-space: nowrap; }
    tbody td { padding: 11px 16px; border-bottom: 1px solid #F1F5F9; vertical-align: middle; }
    tbody tr:hover { background: var(--surface); }
    tbody tr:last-child td { border-bottom: none; }
    .idx { width: 52px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: #94A3B8; font-variant-numeric: tabular-nums; }
    .url a { color: var(--navy); font-weight: 600; text-decoration: none; word-break: break-all; }
    .url a:hover { color: var(--teal); text-decoration: underline; }
    .meta-note { display: inline-block; margin-left: 8px; font-size: 11px; color: var(--teal); font-weight: 600; }
    .cat { font-size: 12px; color: #475569; white-space: nowrap; }
    .prio-wrap { display: flex; align-items: center; gap: 8px; }
    .prio-num { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; font-weight: 700; color: var(--navy); font-variant-numeric: tabular-nums; min-width: 28px; }
    .prio-bar { width: 56px; height: 6px; border-radius: 999px; background: #E2E8F0; overflow: hidden; display: inline-block; }
    .prio-fill { height: 100%; background: var(--teal); display: block; border-radius: 999px; }
    .freq { font-size: 12px; color: #475569; text-transform: capitalize; white-space: nowrap; }
    .date { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #475569; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .footer { margin-top: 28px; padding-top: 18px; border-top: 1px solid var(--border); display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; font-size: 12px; color: var(--muted); }
    .footer a { color: var(--navy); font-weight: 600; text-decoration: none; }
    .footer a:hover { text-decoration: underline; }
    .empty { padding: 36px 20px; text-align: center; color: var(--muted); font-size: 13px; display: none; }
    @media (max-width: 720px) {
      .wrap { padding: 20px 14px 48px; }
      thead th, tbody td { padding: 9px 10px; font-size: 12px; }
      .prio-bar, .cat { display: none; }
      .search { max-width: 100%; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <a href="/" class="brand"><span class="brand-dot"></span>OPES CDMS</a>
      <nav class="nav">
        <a href="/" class="btn">Home</a>
        <a href="/certificates" class="btn">Certificates</a>
        <a href="/directory" class="btn">Clinical Forms</a>
        <a href="${htmlEsc(opts.alternateSitemapHref)}" class="btn">${htmlEsc(opts.alternateSitemapLabel)}</a>
        <a href="${htmlEsc(opts.rawXmlUrl)}" class="btn btn-primary">Raw XML</a>
      </nav>
    </div>
  </header>

  <main class="wrap">
    <section class="hero">
      <div class="eyebrow">${htmlEsc(opts.eyebrow)}</div>
      <h1>${htmlEsc(opts.title)}</h1>
      <p class="lead">${htmlEsc(opts.subtitle)}</p>
    </section>

    <section class="stats">
      <div class="stat">
        <div class="stat-label">Total Indexed URLs</div>
        <div class="stat-val">${opts.entries.length.toLocaleString()}</div>
      </div>
      <div class="stat">
        <div class="stat-label">High-Priority (≥ 0.9)</div>
        <div class="stat-val">${highPriorityCount.toLocaleString()}</div>
      </div>
      <div class="stat">
        <div class="stat-label">Sections</div>
        <div class="stat-val">${categories.length}</div>
      </div>
      <div class="stat">
        <div class="stat-label">Protocol</div>
        <div class="stat-val" style="font-size:20px;padding-top:4px;">Sitemap 0.9</div>
      </div>
    </section>

    <div class="toolbar">
      <div class="tabs" id="tabs">${tabsHtml}</div>
      <input type="search" id="search" class="search" placeholder="Filter URLs…" autocomplete="off" />
    </div>
    <div class="count-line" id="countLine">Showing ${opts.entries.length.toLocaleString()} of ${opts.entries.length.toLocaleString()} URLs</div>

    <div class="table-card">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>URL Path</th>
            <th class="cat">Section</th>
            <th>Priority</th>
            <th>Frequency</th>
            <th>Last Modified</th>
          </tr>
        </thead>
        <tbody id="rows">
          ${rowsHtml}
        </tbody>
      </table>
      <div class="empty" id="emptyState">No URLs match your current filter.</div>
    </div>

    <footer class="footer">
      <span>Search engines automatically receive valid XML at this URL (<a href="${htmlEsc(opts.rawXmlUrl)}">view raw XML</a>).</span>
      <span><a href="/llms.txt">llms.txt</a> · <a href="/robots.txt">robots.txt</a> · Powered by OPES CDMS</span>
    </footer>
  </main>

  <script>
    (function () {
      var activeCat = 'All';
      var q = '';
      var rows = Array.prototype.slice.call(document.querySelectorAll('#rows tr'));
      var tabs = Array.prototype.slice.call(document.querySelectorAll('#tabs .tab'));
      var search = document.getElementById('search');
      var countLine = document.getElementById('countLine');
      var empty = document.getElementById('emptyState');
      function apply() {
        var shown = 0;
        for (var i = 0; i < rows.length; i++) {
          var r = rows[i];
          var catOk = activeCat === 'All' || r.getAttribute('data-cat') === activeCat;
          var qOk = !q || (r.getAttribute('data-search') || '').indexOf(q) !== -1;
          var ok = catOk && qOk;
          r.style.display = ok ? '' : 'none';
          if (ok) shown++;
        }
        countLine.textContent = 'Showing ' + shown.toLocaleString() + ' of ' + rows.length.toLocaleString() + ' URLs';
        empty.style.display = shown === 0 ? 'block' : 'none';
      }
      tabs.forEach(function (t) {
        t.addEventListener('click', function () {
          tabs.forEach(function (x) { x.classList.remove('active'); });
          t.classList.add('active');
          activeCat = t.getAttribute('data-filter') || 'All';
          apply();
        });
      });
      if (search) {
        search.addEventListener('input', function () {
          q = (search.value || '').trim().toLowerCase();
          apply();
        });
      }
    })();
  </script>
</body>
</html>`;
  };

  // ── 2. Core XML Sitemap (Static Pages + Published Blog Posts) ──────────────
  router.get('/sitemap.xml', withSeed, async (req, res) => {
    const origin = resolveOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    const staticPages = [
      {loc: '/', priority: '1.0', changefreq: 'daily'},
      {loc: '/directory', priority: '0.95', changefreq: 'daily'},
      {loc: '/certificates', priority: '0.92', changefreq: 'weekly'},
      {loc: '/departments', priority: '0.9', changefreq: 'weekly'},
      {loc: '/categories', priority: '0.9', changefreq: 'weekly'},
      {loc: '/docs', priority: '0.92', changefreq: 'weekly'},
      {loc: '/docs/getting-started', priority: '0.88', changefreq: 'monthly'},
      {loc: '/docs/clinical-forms', priority: '0.88', changefreq: 'monthly'},
      {loc: '/docs/certificate-security', priority: '0.9', changefreq: 'monthly'},
      {loc: '/docs/qr-verification', priority: '0.88', changefreq: 'monthly'},
      {loc: '/docs/interoperability', priority: '0.9', changefreq: 'monthly'},
      {loc: '/docs/enterprise-dms', priority: '0.86', changefreq: 'monthly'},
      {loc: '/docs/governance-security', priority: '0.88', changefreq: 'monthly'},
      {loc: '/docs/offline-bedside', priority: '0.86', changefreq: 'monthly'},
      {loc: '/docs/api-webhooks', priority: '0.88', changefreq: 'monthly'},
      {loc: '/docs/form-studio-schema', priority: '0.86', changefreq: 'monthly'},
      {loc: '/docs/print-paper-registers', priority: '0.86', changefreq: 'monthly'},
      {loc: '/docs/deployment-troubleshooting', priority: '0.86', changefreq: 'monthly'},
      {loc: '/docs/research-edc-etmf', priority: '0.9', changefreq: 'monthly'},
      {loc: '/how-to', priority: '0.92', changefreq: 'weekly'},
      ...HOW_TO_GUIDES.map((g) => ({
        loc: `/how-to/${g.slug}`,
        priority: '0.88',
        changefreq: 'monthly',
      })),
      {loc: '/what-is-opes-cdms', priority: '0.96', changefreq: 'weekly'},
      {loc: '/research-suite', priority: '0.94', changefreq: 'weekly'},
      {loc: '/developers', priority: '0.95', changefreq: 'weekly'},
      {loc: '/blog', priority: '0.9', changefreq: 'daily'},
      {loc: '/color-coding', priority: '0.88', changefreq: 'monthly'},
      {loc: '/lab-ranges', priority: '0.9', changefreq: 'monthly'},
      {loc: '/pricing', priority: '0.85', changefreq: 'weekly'},
      {loc: '/downloads', priority: '0.9', changefreq: 'weekly'},
      {loc: '/desktop', priority: '0.88', changefreq: 'weekly'},
      {loc: '/mobile', priority: '0.88', changefreq: 'weekly'},
      {loc: '/patient-portal', priority: '0.8', changefreq: 'monthly'},
      {loc: '/get-started', priority: '0.85', changefreq: 'weekly'},
      {loc: '/about', priority: '0.7', changefreq: 'monthly'},
      {loc: '/faq', priority: '0.88', changefreq: 'weekly'},
      {loc: '/contact', priority: '0.7', changefreq: 'monthly'},
      {loc: '/security', priority: '0.7', changefreq: 'monthly'},
      {loc: '/privacy', priority: '0.5', changefreq: 'yearly'},
      {loc: '/terms', priority: '0.5', changefreq: 'yearly'},
      {loc: '/verify', priority: '0.75', changefreq: 'monthly'},
      {loc: '/roi-portal', priority: '0.75', changefreq: 'monthly'},
      {loc: '/hospital-book', priority: '0.75', changefreq: 'monthly'},
      {loc: '/login', priority: '0.5', changefreq: 'monthly'},
    ];
    const staticXml = staticPages.map((p) => {
      const baseUrl = `${origin}${p.loc}`;
      const alternates = ALL_HREFLANG_LINKS.map(
        ({code, hreflang}) =>
          `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${xmlEscape(`${baseUrl}?lang=${code}`)}" />`,
      ).join('\n');
      return `  <url>\n    <loc>${xmlEscape(baseUrl)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${p.changefreq}</changefreq>\n    <priority>${p.priority}</priority>\n${alternates}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${xmlEscape(baseUrl)}" />\n  </url>`;
    });

    const categorizeStatic = (loc: string) => {
      if (loc === '/certificates') return 'Certificates';
      if (loc.startsWith('/docs')) return 'Documentation';
      if (loc.startsWith('/how-to')) return 'How-To Guides';
      if (loc.startsWith('/blog')) return 'Blog Articles';
      return 'Core Pages';
    };

    let blogRows: Array<{slug: string; updatedAt: Date | null}> = [];
    try {
      await ensurePlatformDefaultsSeeded();
      blogRows = await db
        .select({slug: blogPosts.slug, updatedAt: blogPosts.updatedAt})
        .from(blogPosts)
        .where(eq(blogPosts.status, 'PUBLISHED'))
        .orderBy(desc(blogPosts.publishedAt));
    } catch {
      blogRows = [];
    }

    if (wantsHtmlSitemap(req)) {
      const entries: StyledSitemapEntry[] = [
        ...staticPages.map((p) => ({
          loc: `${origin}${p.loc}`,
          pathLabel: p.loc,
          category: categorizeStatic(p.loc),
          priority: p.priority,
          changefreq: p.changefreq,
          lastmod: today,
          altCount: ALL_HREFLANG_LINKS.length,
        })),
        ...blogRows.map((post) => {
          const lastmod = (post.updatedAt ? new Date(post.updatedAt) : new Date()).toISOString().slice(0, 10);
          const pathLabel = `/blog/${post.slug}`;
          return {
            loc: `${origin}/blog/${encodeURIComponent(post.slug)}`,
            pathLabel,
            category: 'Blog Articles',
            priority: '0.82',
            changefreq: 'weekly',
            lastmod,
          };
        }),
      ];
      res.type('text/html; charset=utf-8').send(
        renderStyledSitemapHtml({
          title: 'XML Sitemap',
          eyebrow: 'OPES CDMS · Search Engine Index',
          subtitle:
            'Formatted view of every indexed core page, certificate template directory, technical documentation chapter, how-to playbook, and published clinical article. Search engine crawlers automatically receive valid Sitemap Protocol 0.9 XML at this same URL.',
          entries,
          rawXmlUrl: '/sitemap.xml?format=xml',
          alternateSitemapHref: '/sitemap-forms.xml',
          alternateSitemapLabel: 'Forms Sitemap',
        }),
      );
      return;
    }

    const blogXml = blogRows.map((post) => {
      const lastmod = (post.updatedAt ? new Date(post.updatedAt) : new Date()).toISOString().slice(0, 10);
      const postUrl = `${origin}/blog/${encodeURIComponent(post.slug)}`;
      return `  <url>\n    <loc>${xmlEscape(postUrl)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.82</priority>\n  </url>`;
    });

    res
      .type('application/xml; charset=utf-8')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[...staticXml, ...blogXml].join('\n')}\n</urlset>\n`,
      );
  });

  // ── 3. Dynamic Clinical Forms XML Sitemap (All 1,560 Templates) ───────────
  router.get('/sitemap-forms.xml', withSeed, async (req, res) => {
    const origin = resolveOrigin(req);
    try {
      const rows = await db
        .select({
          code: documentTemplates.code,
          documentType: documentTemplates.documentType,
          updatedAt: documentTemplates.updatedAt,
        })
        .from(documentTemplates)
        .where(eq(documentTemplates.status, 'ACTIVE'))
        .orderBy(asc(documentTemplates.code));

      if (wantsHtmlSitemap(req)) {
        const entries: StyledSitemapEntry[] = rows.map((r) => ({
          loc: `${origin}/directory/${encodeURIComponent(r.code)}`,
          pathLabel: `/directory/${r.code}`,
          category: r.documentType === 'CERTIFICATE' ? 'Certificates' : r.documentType || 'FORM',
          priority: r.documentType === 'CERTIFICATE' ? '0.88' : '0.80',
          changefreq: 'weekly',
          lastmod: (r.updatedAt ? new Date(r.updatedAt) : new Date()).toISOString().slice(0, 10),
        }));
        res.type('text/html; charset=utf-8').send(
          renderStyledSitemapHtml({
            title: 'Clinical Forms & Certificates Sitemap',
            eyebrow: 'OPES CDMS · Template Catalog Index',
            subtitle:
              'Formatted directory of every active clinical form, consent, note, order, register, and certificate template indexed for search engines. Crawlers automatically receive pure XML at this URL.',
            entries,
            rawXmlUrl: '/sitemap-forms.xml?format=xml',
            alternateSitemapHref: '/sitemap.xml',
            alternateSitemapLabel: 'Core Sitemap',
          }),
        );
        return;
      }

      const urls = rows
        .map((r) => {
          const lastmod = (r.updatedAt ? new Date(r.updatedAt) : new Date()).toISOString().slice(0, 10);
          return `  <url>\n    <loc>${xmlEscape(`${origin}/directory/${encodeURIComponent(r.code)}`)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`;
        })
        .join('\n');

      res
        .type('application/xml; charset=utf-8')
        .send(
          `<?xml version="1.0" encoding="UTF-8"?>\n<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
        );
    } catch {
      res.status(500).type('text/plain').send('Unable to generate forms sitemap.');
    }
  });

  // ── 4. llms.txt & llms-full.txt (GEO — Generative Engine Optimization) ─────
  router.get('/llms.txt', withSeed, async (req, res) => {
    const origin = resolveOrigin(req);
    try {
      const {content} = await getLlmsTxtContent(origin);
      res.type('text/plain; charset=utf-8').send(content);
    } catch {
      res.status(500).type('text/plain').send('Unable to generate llms.txt');
    }
  });

  router.get('/llms-full.txt', withSeed, async (req, res) => {
    const origin = resolveOrigin(req);
    try {
      const [depts, tpls] = await Promise.all([
        db.select().from(departments).orderBy(asc(departments.sortOrder), asc(departments.name)),
        db
          .select({
            code: documentTemplates.code,
            title: documentTemplates.title,
            departmentCode: documentTemplates.departmentCode,
            documentType: documentTemplates.documentType,
            pageSize: documentTemplates.pageSize,
            description: documentTemplates.description,
          })
          .from(documentTemplates)
          .where(eq(documentTemplates.status, 'ACTIVE'))
          .orderBy(asc(documentTemplates.departmentCode), asc(documentTemplates.code)),
      ]);

      const deptNameByCode = new Map(depts.map((d) => [d.code, d.name]));
      const grouped = new Map<string, typeof tpls>();
      for (const t of tpls) {
        const list = grouped.get(t.departmentCode) ?? [];
        list.push(t);
        grouped.set(t.departmentCode, list);
      }

      const chunks: string[] = [
        '# OPES CDMS — Complete Public Clinical & Hospital Forms Index',
        '',
        `> Total active templates: ${tpls.length} across ${depts.length} hospital departments. Zero patient data is exposed in this public discovery catalog.`,
        '',
      ];

      for (const [deptCode, items] of grouped.entries()) {
        chunks.push(`## ${deptNameByCode.get(deptCode) ?? deptCode} (${deptCode}) — ${items.length} forms`);
        for (const t of items) {
          chunks.push(
            `- [${t.title} (${t.code})](${origin}/directory/${encodeURIComponent(t.code)}) — ${t.documentType}, ${t.pageSize}. ${t.description}`,
          );
        }
        chunks.push('');
      }

      res.type('text/plain; charset=utf-8').send(chunks.join('\n'));
    } catch {
      res.status(500).type('text/plain').send('Unable to generate llms-full.txt');
    }
  });

  // ── 5. Public Zero-PHI Clinical Forms Directory API ────────────────────────
  const ADMIN_DEPT_CODES = new Set(['ADMIN', 'HR', 'INV', 'FIN', 'FAC', 'IT']);
  const RESEARCH_DEPT_CODES = new Set(['EDC', 'ETMF']);

  router.get('/api/v1/public/categories', withSeed, async (_req, res) => {
    try {
      const [tplRows, depts] = await Promise.all([
        db
          .select({
            category: documentTemplates.category,
            departmentCode: documentTemplates.departmentCode,
            documentType: documentTemplates.documentType,
            code: documentTemplates.code,
          })
          .from(documentTemplates)
          .where(eq(documentTemplates.status, 'ACTIVE'))
          .orderBy(asc(documentTemplates.category), asc(documentTemplates.departmentCode), asc(documentTemplates.code)),
        db
          .select({code: departments.code, name: departments.name})
          .from(departments)
          .orderBy(asc(departments.sortOrder), asc(departments.name)),
      ]);

      const catMap = new Map<
        string,
        {
          category: string;
          templateCount: number;
          deptSet: Set<string>;
          typeSet: Set<string>;
          sampleCode: string;
        }
      >();
      const typeMap = new Map<string, number>();

      for (const row of tplRows) {
        const cat = (row.category || 'General').trim();
        let entry = catMap.get(cat);
        if (!entry) {
          entry = {
            category: cat,
            templateCount: 0,
            deptSet: new Set<string>(),
            typeSet: new Set<string>(),
            sampleCode: row.code,
          };
          catMap.set(cat, entry);
        }
        entry.templateCount += 1;
        entry.deptSet.add(row.departmentCode);
        entry.typeSet.add(row.documentType);
        typeMap.set(row.documentType, (typeMap.get(row.documentType) ?? 0) + 1);
      }

      const categories = Array.from(catMap.values())
        .map((entry) => {
          const deptList = Array.from(entry.deptSet).sort();
          const typeList = Array.from(entry.typeSet).sort();
          const isResearch =
            deptList.length > 0 && deptList.every((code) => RESEARCH_DEPT_CODES.has(code));
          const isAdminOps =
            !isResearch && deptList.length > 0 && deptList.every((code) => ADMIN_DEPT_CODES.has(code));
          const group: 'CLINICAL' | 'ADMIN_OPS' | 'RESEARCH' = isResearch
            ? 'RESEARCH'
            : isAdminOps
              ? 'ADMIN_OPS'
              : 'CLINICAL';
          return {
            category: entry.category,
            group,
            templateCount: entry.templateCount,
            departments: deptList,
            documentTypes: typeList,
            sampleCode: entry.sampleCode,
          };
        })
        .sort((a, b) => {
          const groupRank = {CLINICAL: 0, ADMIN_OPS: 1, RESEARCH: 2};
          if (groupRank[a.group] !== groupRank[b.group]) {
            return groupRank[a.group] - groupRank[b.group];
          }
          if (b.templateCount !== a.templateCount) return b.templateCount - a.templateCount;
          return a.category.localeCompare(b.category);
        });

      const byDocType = Array.from(typeMap.entries())
        .map(([documentType, cnt]) => ({documentType, count: cnt}))
        .sort((a, b) => b.count - a.count);

      res.json({
        categories,
        byDocType,
        departments: depts,
        totalTemplates: tplRows.length,
        totalCategories: categories.length,
        totalDepartments: depts.length,
      });
    } catch {
      res.status(500).json({error: 'Unable to load form categories directory.'});
    }
  });

  router.get('/api/v1/public/forms', withSeed, async (req, res) => {
    try {
      const q = String(req.query['q'] ?? '').trim();
      const dept = String(req.query['dept'] ?? 'ALL').trim().toUpperCase();
      const docType = String(req.query['type'] ?? 'ALL').trim().toUpperCase();
      const category = String(req.query['category'] ?? '').trim();
      const page = Math.max(1, Number(req.query['page'] ?? 1) || 1);
      const pageSize = Math.min(60, Math.max(1, Number(req.query['pageSize'] ?? 24) || 24));

      const conditions = [eq(documentTemplates.status, 'ACTIVE')];
      if (dept && dept !== 'ALL') conditions.push(eq(documentTemplates.departmentCode, dept));
      if (docType && docType !== 'ALL') conditions.push(eq(documentTemplates.documentType, docType));
      if (category && category.toUpperCase() !== 'ALL') {
        conditions.push(sql`lower(${documentTemplates.category}) = ${category.toLowerCase()}`);
      }
      if (q) {
        const tokens = q.split(/\s+/).map((t) => t.trim()).filter(Boolean).slice(0, 6);
        for (const tok of tokens) {
          const {terms, deptCodes} = expandMultilingualSearchTerms(tok);
          const clauses: SQL[] = [];
          for (const term of terms) {
            const pattern = `%${term}%`;
            const termCond = or(
              ilike(documentTemplates.title, pattern),
              ilike(documentTemplates.code, pattern),
              ilike(documentTemplates.departmentCode, pattern),
              ilike(documentTemplates.description, pattern),
              ilike(documentTemplates.category, pattern),
              ilike(documentTemplates.documentType, pattern),
            );
            if (termCond) clauses.push(termCond);
          }
          if (deptCodes.length > 0) {
            clauses.push(inArray(documentTemplates.departmentCode, deptCodes));
          }
          const tokCond = clauses.length > 0 ? or(...clauses) : undefined;
          if (tokCond) conditions.push(tokCond);
        }
      }

      const whereClause = and(...conditions);
      const [[{total}], rows, depts] = await Promise.all([
        db.select({total: count()}).from(documentTemplates).where(whereClause),
        db
          .select({
            code: documentTemplates.code,
            title: documentTemplates.title,
            departmentCode: documentTemplates.departmentCode,
            documentType: documentTemplates.documentType,
            category: documentTemplates.category,
            pageSize: documentTemplates.pageSize,
            orientation: documentTemplates.orientation,
            description: documentTemplates.description,
            retentionYears: documentTemplates.retentionYears,
            requiresCosign: documentTemplates.requiresCosign,
            currentVersion: documentTemplates.currentVersion,
            downloadCount: documentTemplates.downloadCount,
          })
          .from(documentTemplates)
          .where(whereClause)
          .orderBy(asc(documentTemplates.departmentCode), asc(documentTemplates.title))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.select({code: departments.code, name: departments.name}).from(departments).orderBy(asc(departments.sortOrder), asc(departments.name)),
      ]);

      const deptMap = new Map(depts.map((d) => [d.code, d.name]));
      res.json({
        forms: rows.map((r) => ({...r, departmentName: deptMap.get(r.departmentCode) ?? r.departmentCode})),
        departments: depts,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch {
      res.status(500).json({error: 'Unable to load public clinical forms directory.'});
    }
  });

  router.get('/api/v1/public/forms/:code', withSeed, async (req, res) => {
    try {
      const code = String(req.params['code'] ?? '').trim().toUpperCase();
      if (!code || code.length > 64) {
        res.status(400).json({error: 'Invalid form code.'});
        return;
      }
      const [tpl] = await db
        .select()
        .from(documentTemplates)
        .where(and(sql`UPPER(${documentTemplates.code}) = ${code}`, eq(documentTemplates.status, 'ACTIVE')))
        .limit(1);
      if (!tpl) {
        res.status(404).json({error: 'Clinical form not found.'});
        return;
      }
      const [dept] = await db
        .select()
        .from(departments)
        .where(eq(departments.code, tpl.departmentCode))
        .limit(1);

      const schema = (tpl.schemaJson ?? {sections: []}) as {
        hospitalBanner?: string;
        sections?: Array<{
          id: string;
          title: string;
          description?: string;
          fields?: Array<{key: string; label: string; type: string; required?: boolean}>;
        }>;
      };

      const related = await db
        .select({
          code: documentTemplates.code,
          title: documentTemplates.title,
          documentType: documentTemplates.documentType,
          downloadCount: documentTemplates.downloadCount,
        })
        .from(documentTemplates)
        .where(and(eq(documentTemplates.departmentCode, tpl.departmentCode), eq(documentTemplates.status, 'ACTIVE'), sql`${documentTemplates.code} <> ${tpl.code}`))
        .orderBy(desc(documentTemplates.downloadCount), desc(documentTemplates.updatedAt))
        .limit(6);

      res.json({
        form: {
          code: tpl.code,
          title: tpl.title,
          departmentCode: tpl.departmentCode,
          departmentName: dept?.name ?? tpl.departmentCode,
          documentType: tpl.documentType,
          category: tpl.category,
          currentVersion: tpl.currentVersion,
          pageSize: tpl.pageSize,
          orientation: tpl.orientation,
          description: tpl.description,
          retentionYears: tpl.retentionYears,
          requiresCosign: tpl.requiresCosign,
          downloadCount: tpl.downloadCount,
          updatedAt: tpl.updatedAt.toISOString(),
          hospitalBanner: schema.hospitalBanner ?? '',
          schemaJson: tpl.schemaJson,
          sections: (schema.sections ?? []).map((s) => ({
            id: s.id,
            title: s.title,
            description: s.description ?? '',
            fields: (s.fields ?? []).map((f) => ({
              label: f.label,
              type: f.type,
              required: Boolean(f.required),
            })),
          })),
        },
        related,
      });
    } catch {
      res.status(500).json({error: 'Unable to load form details.'});
    }
  });

  // Public Download Counter Increment (Zero-PHI template blueprint)
  router.post('/api/v1/public/forms/:code/download', withSeed, async (req, res) => {
    try {
      const code = String(req.params['code'] ?? '').trim().toUpperCase();
      if (!code || code.length > 64 || !/^[A-Z0-9_-]+$/.test(code)) {
        res.status(400).json({error: 'Invalid form code.'});
        return;
      }
      const [updated] = await db
        .update(documentTemplates)
        .set({
          downloadCount: sql`${documentTemplates.downloadCount} + 1`,
        })
        .where(and(sql`UPPER(${documentTemplates.code}) = ${code}`, eq(documentTemplates.status, 'ACTIVE')))
        .returning({code: documentTemplates.code, downloadCount: documentTemplates.downloadCount});
      if (!updated) {
        res.status(404).json({error: 'Clinical form not found.'});
        return;
      }
      res.json({code: updated.code, downloadCount: updated.downloadCount});
    } catch {
      res.status(500).json({error: 'Unable to record form download.'});
    }
  });

  // ── 6. Public Contact Inquiry Submission ───────────────────────────────────
  router.post('/api/v1/public/contact', async (req, res) => {
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(120),
        email: z.string().trim().email().max(160),
        organization: z.string().trim().max(160).optional(),
        topic: z.enum(['GENERAL', 'DEMO', 'FORMS_CATALOG', 'SECURITY_COMPLIANCE', 'SUPPORT']).optional(),
        message: z.string().trim().min(10).max(2000),
        website: z.string().max(120).optional(), // honeypot
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({error: 'Please enter your name, a valid email, and a message (at least 10 characters).'});
      return;
    }

    // Silent success on bot honeypot
    if (parsed.data.website && parsed.data.website.trim().length > 0) {
      res.status(201).json({received: true, reference: 'INQ-RECEIVED'});
      return;
    }

    try {
      const ref = `INQ-${Date.now().toString(36).toUpperCase()}`;
      await db.insert(outboundMessages).values({
        messageCode: ref,
        channel: 'CONTACT_FORM',
        recipient: 'info@opescdms.org',
        subject: `[${parsed.data.topic || 'GENERAL'}] ${parsed.data.name}${parsed.data.organization ? ` · ${parsed.data.organization}` : ''}`,
        bodyPreview: `From: ${parsed.data.email} — ${parsed.data.message.slice(0, 320)}`,
        status: 'QUEUED',
        provider: 'PUBLIC_CONTACT',
      });
      res.status(201).json({received: true, reference: ref});
    } catch {
      res.status(500).json({error: 'Unable to submit your message right now. Please try again.'});
    }
  });

  return router;
}

/**
 * Dynamically injects route-specific SEO, OpenGraph, canonical URL, and JSON-LD
 * into production index.html so search engines and AI crawlers see tailored metadata.
 */
export async function injectRouteSeoHtml(baseHtml: string, reqPath: string, origin: string): Promise<string> {
  const [rawPathname, rawQuery = ''] = reqPath.split('?');
  const cleanPath = rawPathname?.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(rawQuery);
  const requestedLang = params.get('lang');
  const {lang, entry: seoEntry} = getSeoForLang(requestedLang);

  let title = seoEntry.title;
  let description = seoEntry.description;
  let keywords = seoEntry.keywords;
  let extraJsonLd = '';

  try {
    if (cleanPath.startsWith('/directory/')) {
      const code = decodeURIComponent(cleanPath.slice('/directory/'.length)).toUpperCase();
      const [tpl] = await db
        .select({
          code: documentTemplates.code,
          title: documentTemplates.title,
          description: documentTemplates.description,
          departmentCode: documentTemplates.departmentCode,
          documentType: documentTemplates.documentType,
          pageSize: documentTemplates.pageSize,
          updatedAt: documentTemplates.updatedAt,
        })
        .from(documentTemplates)
        .where(and(sql`UPPER(${documentTemplates.code}) = ${code}`, eq(documentTemplates.status, 'ACTIVE')))
        .limit(1);

      if (tpl) {
        const localizedTitle = translateClinicalText(tpl.title, lang);
        title = `${localizedTitle} (${tpl.code}) — OPES CDMS`;
        description = `${tpl.description} (${tpl.code}, ${tpl.pageSize}, 20 languages).`.slice(0, 160);
        const jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'MedicalWebPage',
          name: `${localizedTitle} (${tpl.code})`,
          inLanguage: ALL_HREFLANG_LINKS.map((h) => h.hreflang),
          description: tpl.description,
          url: `${origin}/directory/${encodeURIComponent(tpl.code)}${requestedLang ? `?lang=${encodeURIComponent(lang)}` : ''}`,
          dateModified: tpl.updatedAt.toISOString(),
          specialty: tpl.departmentCode,
          breadcrumb: {
            '@type': 'BreadcrumbList',
            itemListElement: [
              {'@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/`},
              {'@type': 'ListItem', position: 2, name: 'Clinical Forms', item: `${origin}/directory`},
              {'@type': 'ListItem', position: 3, name: localizedTitle, item: `${origin}/directory/${encodeURIComponent(tpl.code)}`},
            ],
          },
        };
        extraJsonLd = `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`;
      }
    } else if (!requestedLang && cleanPath === '/directory') {
      title = 'Clinical Forms Directory — 1,560 Hospital & Research Templates | OPES CDMS';
      description = 'Search and browse 1,560 structured hospital CDMS, EDC eCRF, and DIA eTMF templates, consent forms, nursing notes, lab orders, and SOPs in 20 languages.';
    } else if (!requestedLang && cleanPath === '/departments') {
      title = 'Hospital & Research Departments Directory (31) | OPES CDMS';
      description = 'Explore 1,560 clinical forms, consents, assessments, operational SOPs, EDC eCRFs, and eTMF templates across 31 hospital, administrative, and clinical research departments.';
    } else if (!requestedLang && cleanPath === '/categories') {
      title = 'Form Categories Directory (75 Categories & 11 Types) | OPES CDMS';
      description = 'Browse all 75 clinical, administrative, Clinical Trial EDC (eCRF), and DIA eTMF (Zones 01–11) form categories plus 11 document types across 1,560 active templates.';
    } else if (!requestedLang && cleanPath === '/about') {
      title = 'About OPES CDMS — Healthcare Document Management';
      description = 'Learn how OPES CDMS helps hospitals standardize clinical forms in 20 languages, protect records integrity, and streamline medical records workflows worldwide.';
    } else if (!requestedLang && cleanPath === '/faq') {
      title = `Clinical Forms, Certificates & CDMS FAQ (${PUBLIC_FAQS.length} Answers) | OPES CDMS`;
      description =
        '48 direct answers across 8 domains covering structured clinical forms, Hospital Seal Studio, responsive certificates, QR verification, HIPAA/ISO 15489 retention, HL7 FHIR export, Enterprise DMS, and offline charting.';
      const faqJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: PUBLIC_FAQS.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: {'@type': 'Answer', text: f.answer},
        })),
      };
      extraJsonLd = `<script type="application/ld+json">${JSON.stringify(faqJsonLd).replace(/</g, '\\u003c')}</script>`;
    } else if (!requestedLang && cleanPath === '/contact') {
      title = 'Contact OPES CDMS — Deployments & Support';
      description = 'Contact the OPES CDMS team for hospital deployments, clinical form catalog inquiries, compliance documentation, or technical support.';
    } else if (!requestedLang && cleanPath === '/security') {
      title = 'Security & Compliance — OPES CDMS';
      description = 'Zero-PHI public catalog, role-based access control, SHA-256 tamper-evident audit chains, retention governance, and encryption standards.';
    } else if (!requestedLang && cleanPath === '/privacy') {
      title = 'Privacy Policy — OPES CDMS';
      description = 'Read how OPES CDMS protects patient privacy and keeps the public clinical forms directory free of personal health information.';
    } else if (!requestedLang && cleanPath === '/terms') {
      title = 'Terms of Service — OPES CDMS';
      description = 'Terms governing use of the OPES CDMS public clinical forms directory, verification service, and institutional workspace.';
    } else if (!requestedLang && cleanPath === '/color-coding') {
      title = 'Clinical Color Coding & Hospital Safety Signals | OPES CDMS';
      description =
        'Hospital visual safety palette: Crimson Red critical panic/allergy alerts, Telemetry Amber precautions, Sky Blue vitals, Cyan lab panels, Emerald Rx/normal, 5-level ED triage, vacutainer tube tops, and biohazard bins.';
    } else if (!requestedLang && cleanPath === '/lab-ranges') {
      title = 'Proposed Hospital Laboratory Reference Ranges & Critical Values | OPES CDMS';
      description =
        'Harmonized Adult, Female, Pediatric, and Pregnancy reference intervals (Conventional & SI units), tube top pairings, and Red critical panic callback limits across 31 core hospital lab analytes.';
    } else if (cleanPath === '/how-to' || cleanPath.startsWith('/how-to/')) {
      const slug = cleanPath.startsWith('/how-to/')
        ? decodeURIComponent(cleanPath.slice('/how-to/'.length)).toLowerCase()
        : '';
      const guide = slug ? HOW_TO_GUIDES.find((g) => g.slug === slug) : null;
      if (guide) {
        title = `${guide.title} | OPES CDMS How-To Playbooks`;
        description = guide.summary.slice(0, 160);
        const howToJsonLd = {
          '@context': 'https://schema.org',
          '@type': 'HowTo',
          name: guide.title,
          description: guide.summary,
          totalTime: `PT${guide.estimatedMinutes}M`,
          url: `${origin}/how-to/${guide.slug}`,
          step: guide.steps.map((s, idx) => ({
            '@type': 'HowToStep',
            position: idx + 1,
            name: s.title,
            text: s.instruction,
          })),
        };
        extraJsonLd = `<script type="application/ld+json">${JSON.stringify(howToJsonLd).replace(/</g, '\\u003c')}</script>`;
      } else {
        title = `Hospital How-To Playbooks & Step-by-Step SOPs (${HOW_TO_GUIDES.length} Guides) | OPES CDMS`;
        description =
          '16 actionable hospital Standard Operating Procedures (SOPs) with interactive checklists and QR codes for form filling, Hospital Seal Studio, QR verification, HL7/FHIR export, and offline charting.';
        const collectionJsonLd = {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: title,
          description,
          url: `${origin}/how-to`,
          hasPart: HOW_TO_GUIDES.map((g) => ({
            '@type': 'HowTo',
            name: g.title,
            url: `${origin}/how-to/${g.slug}`,
          })),
        };
        extraJsonLd = `<script type="application/ld+json">${JSON.stringify(collectionJsonLd).replace(/</g, '\\u003c')}</script>`;
      }
    } else if (cleanPath === '/docs' || cleanPath.startsWith('/docs/')) {
      const section = cleanPath.startsWith('/docs/') ? decodeURIComponent(cleanPath.slice('/docs/'.length)) : 'getting-started';
      const docsTitleMap: Record<string, string> = {
        'getting-started': 'Getting Started & Multi-Campus Setup | OPES CDMS Docs',
        'clinical-forms': 'Clinical Form Filling, Cloning, Drafts & Suggestions | OPES CDMS Docs',
        'certificate-security': '24 Precision-Measured Certificate Borders & ISO 216 Specs | OPES CDMS Docs',
        'qr-verification': 'QR Authenticity Verification, SHA-256 Sealing & Signatures | OPES CDMS Docs',
        interoperability: 'HL7 FHIR R4, HL7 v2.5.1 & ERP Interoperability Reference | OPES CDMS Docs',
        'enterprise-dms': 'Enterprise DMS Vault, Zonal OCR, Legal Holds & 4-Eyes Disposal | OPES CDMS Docs',
        'governance-security': 'Multi-Tenant Security, RBAC Matrix & Hash-Chained Audits | OPES CDMS Docs',
        'offline-bedside': 'Offline-First Bedside Resilience, Voice & 20 Languages | OPES CDMS Docs',
        'api-webhooks': 'REST API Endpoints & HMAC-SHA256 Webhook Reference | OPES CDMS Docs',
        'form-studio-schema': 'Form Studio & JSON Schema Authoring Specification | OPES CDMS Docs',
        'print-paper-registers': 'ISO 216 Paper Sizes, Vector PDF Engine & Wide Registers | OPES CDMS Docs',
        'deployment-troubleshooting': 'Deployment, Health Probes & Troubleshooting Matrix | OPES CDMS Docs',
        'research-edc-etmf': 'Clinical Research Suite — EDC (eCRF) & DIA eTMF Reference | OPES CDMS Docs',
      };
      title =
        docsTitleMap[section] ||
        'OPES CDMS Documentation (13 Chapters) — Clinical Forms, Certificates & Research';
      description =
        'Official 13-chapter technical and clinical manual for OPES CDMS: form filling, 24 ISO 216 measured certificate security frames, REST/Webhook APIs, Form Studio JSON schemas, QR verification, HL7 FHIR R4, OCR vaulting, EDC/eTMF research suite, and SRE troubleshooting.';
      const docsJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'TechArticle',
        headline: title,
        description,
        url: `${origin}${cleanPath}`,
        publisher: {'@type': 'Organization', name: 'OPES CDMS'},
      };
      extraJsonLd = `<script type="application/ld+json">${JSON.stringify(docsJsonLd).replace(/</g, '\\u003c')}</script>`;
    } else if (cleanPath.startsWith('/blog/')) {
      await ensurePlatformDefaultsSeeded();
      const slug = decodeURIComponent(cleanPath.slice('/blog/'.length)).toLowerCase();
      const [post] = await db
        .select()
        .from(blogPosts)
        .where(and(eq(blogPosts.slug, slug), eq(blogPosts.status, 'PUBLISHED')))
        .limit(1);
      if (post) {
        title = `${post.title} | OPES CDMS Knowledge Hub`;
        description = (post.seoDescription || post.summary || title).slice(0, 160);
        if (post.seoKeywords) keywords = post.seoKeywords;
        const ratingAvg = post.ratingCount > 0 ? Number((post.ratingSum / post.ratingCount).toFixed(2)) : 0;
        const blogJsonLd: Record<string, unknown> = {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: post.title,
          description,
          keywords: post.seoKeywords || post.category,
          articleSection: post.category,
          version: `v${post.versionNumber ?? 1}`,
          author: {'@type': 'Organization', name: post.authorName},
          datePublished: (post.publishedAt ?? post.createdAt).toISOString(),
          dateModified: post.updatedAt.toISOString(),
          url: `${origin}/blog/${encodeURIComponent(post.slug)}`,
          publisher: {'@type': 'Organization', name: 'OPES CDMS'},
        };
        if (post.ratingCount > 0 && ratingAvg > 0) {
          blogJsonLd['aggregateRating'] = {
            '@type': 'AggregateRating',
            ratingValue: ratingAvg,
            ratingCount: post.ratingCount,
            bestRating: 5,
            worstRating: 1,
          };
        }
        extraJsonLd = `<script type="application/ld+json">${JSON.stringify(blogJsonLd).replace(/</g, '\\u003c')}</script>`;
      }
    } else if (!requestedLang && (cleanPath === '/what-is-opes-cdms' || cleanPath === '/what-is-opes')) {
      title = 'What Is OPES CDMS? Complete Platform Guide, Features & Boundaries';
      description = 'Definitive guide to OPES CDMS: 1,472+ governed clinical forms, QR authenticity verification, clinical color coding, EMR Forms API, what it solves, and what it is not.';
      keywords = 'what is OPES CDMS, hospital clinical documentation management system, CDMS vs EMR, clinical forms API, Medicuria EMR, OPES Health Network';
    } else if (!requestedLang && (cleanPath === '/developers' || cleanPath === '/api-portal' || cleanPath === '/api-docs')) {
      title = 'EMR / IHIS Clinical Forms API, Embed SDK & Pricing | OPES CDMS';
      description = 'Import 1,472+ styled clinical forms, CSS tokens, JSON Schema, FHIR R4 outputs, and white-label embedded forms directly into your EMR or IHIS via metered API.';
      keywords = 'clinical forms API, EMR form builder API, IHIS clinical templates API, FHIR Questionnaire API, embeddable hospital forms SDK, white label clinical forms pricing';
    } else if (!requestedLang && cleanPath === '/blog') {
      title = 'Clinical Forms, CDMS & Interoperability Guides (100+ Articles) | OPES CDMS';
      description = 'Explore 100+ peer-reviewed hospital guides covering clinical forms standardization, hospital seals & certificates, HL7 FHIR interoperability, HIPAA/JCI compliance, and OCR digitization.';
    } else if (!requestedLang && cleanPath === '/login') {
      title = 'Sign In — OPES CDMS';
      description = 'Authorized clinician and medical records staff login for OPES CDMS.';
    }
  } catch {
    // fallback gracefully to baseHtml metadata
  }

  const pageUrlBase = `${origin}${cleanPath === '/' ? '' : cleanPath}`;
  const canonical = requestedLang ? `${pageUrlBase}?lang=${encodeURIComponent(lang)}` : `${origin}${cleanPath === '/' ? '/' : cleanPath}`;
  const hreflangTags = [
    ...ALL_HREFLANG_LINKS.map(
      ({code, hreflang}) =>
        `<link rel="alternate" hreflang="${hreflang}" href="${htmlEscape(`${pageUrlBase || origin}?lang=${code}`)}" />`,
    ),
    `<link rel="alternate" hreflang="x-default" href="${htmlEscape(pageUrlBase || `${origin}/`)}" />`,
  ].join('\n    ');

  let out = baseHtml
    .replace(/<html lang="[^"]*">/, `<html lang="${htmlEscape(seoEntry.hreflang)}">`)
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${htmlEscape(title)}</title>`)
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/, `<meta name="description" content="${htmlEscape(description)}" />`)
    .replace(/<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/, `<meta name="keywords" content="${htmlEscape(keywords)}" />`)
    .replace(/<meta property="og:locale" content="[^"]*"\s*\/?>/, `<meta property="og:locale" content="${htmlEscape(seoEntry.ogLocale)}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${htmlEscape(title)}" />`)
    .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${htmlEscape(description)}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${htmlEscape(title)}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${htmlEscape(description)}" />`)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${htmlEscape(canonical)}" />`)
    .replace(/(?:<link rel="alternate" hreflang="[^"]*" href="[^"]*"\s*\/>\s*)+/, `${hreflangTags}\n    `);

  if (extraJsonLd) {
    out = out.replace('</head>', `${extraJsonLd}\n  </head>`);
  }
  return out;
}
