import {Fragment, useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  FlaskConical,
  HelpCircle,
  History,
  Info,
  Mail,
  MessageSquare,
  Palette,
  Printer,
  QrCode,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {HospitalBranding} from '../shared/types.ts';
import {authFetch} from '../lib/firebase.ts';
import {ClinicalQrCode} from './ClinicalQrCode.tsx';
import {PublicChrome} from './PublicChrome.tsx';

export interface PublicBlogPostSummary {
  id: number;
  slug: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  authorName: string;
  coverImageUrl: string;
  seoDescription: string;
  seoKeywords?: string;
  readingMinutes?: number;
  relatedFormCodes?: string[];
  versionNumber?: number;
  contentHash?: string;
  ratingSum?: number;
  ratingCount?: number;
  ratingAvg?: number;
  commentCount?: number;
  featured?: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface BlogCommentItem {
  id: number;
  postId: number;
  authorName: string;
  authorRole: string;
  isVerifiedStaff: boolean;
  body: string;
  status: 'VISIBLE' | 'HIDDEN' | string;
  moderatedBy: string;
  moderatedAt: string | null;
  createdAt: string;
}

interface BlogRevisionItem {
  id: number;
  versionNumber: number;
  title: string;
  summary: string;
  content: string;
  contentHash: string;
  changeSummary: string;
  editorName: string;
  createdAt: string;
}

interface RelatedBlogItem {
  id: number;
  slug: string;
  title: string;
  category: string;
  summary: string;
  readingMinutes: number;
  versionNumber: number;
  ratingAvg: number;
  ratingCount: number;
  publishedAt: string | null;
}

interface PublicBlogViewProps {
  slug?: string | null;
  branding: HospitalBranding;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

function isSafeMarkdownHref(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Render inline markdown links (`[text](url)`), bold (`**...**`), code (`` `...` ``), and italic (`*...*`) safely as React nodes. */
function renderInlineMarkdown(text: string): ReactNode[] {
  const parts = text.split(/(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('[') && part.includes('](') && part.endsWith(')')) {
      const m = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
      if (m && isSafeMarkdownHref(m[2])) {
        const isExternal = /^https?:\/\//i.test(m[2]);
        return (
          <a
            key={idx}
            href={m[2]}
            {...(isExternal ? {target: '_blank', rel: 'noopener noreferrer'} : {})}
            className="font-semibold text-teal-700 underline decoration-teal-300 underline-offset-2 hover:text-navy hover:decoration-navy"
          >
            {renderInlineMarkdown(m[1])}
          </a>
        );
      }
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {renderInlineMarkdown(part.slice(2, -2))}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-600">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[0.88em] text-navy"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function extractToc(content: string): Array<{id: string; text: string}> {
  const items: Array<{id: string; text: string}> = [];
  let inCode = false;
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    if (trimmed.startsWith('## ')) {
      const text = trimmed.slice(3).trim();
      items.push({id: slugifyHeading(text), text});
    }
  }
  return items;
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

const HEADING_RE = /^(#{1,4})\s+(.+)$/;
const TABLE_SEP_RE = /^\|?[\s:|-]+\|?$/;
const UL_ITEM_RE = /^[-*]\s+(.+)$/;
const OL_ITEM_RE = /^\d+\.\s+(.+)$/;
const HR_RE = /^(?:---|===|\*\*\*)$/;

function renderMarkdownBlocks(content: string): ReactNode[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const nodes: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      nodes.push(
        <div key={key++} className="my-5 rounded-md border border-slate-200 bg-slate-900 text-slate-100 overflow-x-auto">
          {lang && (
            <div className="px-3.5 py-1.5 border-b border-slate-800 text-[10.5px] font-mono uppercase tracking-wider text-slate-400">
              {lang}
            </div>
          )}
          <pre className="p-3.5 text-xs sm:text-[13px] font-mono leading-relaxed overflow-x-auto">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>,
      );
      continue;
    }

    // Horizontal rule
    if (HR_RE.test(trimmed)) {
      nodes.push(<hr key={key++} className="my-7 border-t border-slate-200" />);
      i++;
      continue;
    }

    // Headings (#, ##, ###, ####) — never swallow subsequent lines
    const headingMatch = HEADING_RE.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      if (level === 1) {
        nodes.push(
          <h2 key={key++} className="font-display text-2xl font-bold text-slate-900 mt-8 mb-3 tracking-tight">
            {renderInlineMarkdown(text)}
          </h2>,
        );
      } else if (level === 2) {
        nodes.push(
          <h2
            key={key++}
            id={slugifyHeading(text)}
            className="scroll-mt-24 font-display text-xl sm:text-2xl font-bold text-slate-900 mt-9 mb-3 tracking-tight pb-1.5 border-b border-slate-200/80"
          >
            {renderInlineMarkdown(text)}
          </h2>,
        );
      } else if (level === 3) {
        nodes.push(
          <h3 key={key++} className="font-display text-lg font-bold text-slate-900 mt-6 mb-2 tracking-tight">
            {renderInlineMarkdown(text)}
          </h3>,
        );
      } else {
        nodes.push(
          <h4 key={key++} className="text-sm font-bold uppercase tracking-wider text-navy mt-5 mb-2">
            {renderInlineMarkdown(text)}
          </h4>,
        );
      }
      i++;
      continue;
    }

    // Blockquotes (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      nodes.push(
        <blockquote
          key={key++}
          className="my-5 rounded-md border border-slate-200 bg-slate-50/85 px-4 py-3 text-sm sm:text-base text-slate-700 leading-relaxed"
        >
          {renderInlineMarkdown(quoteLines.join(' '))}
        </blockquote>,
      );
      continue;
    }

    // Pipe tables
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      lines[i + 1].trim().startsWith('|') &&
      TABLE_SEP_RE.test(lines[i + 1].trim())
    ) {
      const headers = parseTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseTableRow(lines[i].trim()));
        i++;
      }
      nodes.push(
        <div key={key++} className="my-5 overflow-x-auto rounded-md border border-slate-200 bg-white">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                {headers.map((h, hi) => (
                  <th key={hi} className="py-2.5 px-3.5 whitespace-nowrap">
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, ri) => (
                <tr key={ri} className="align-top hover:bg-slate-50/60">
                  {row.map((cell, ci) => (
                    <td key={ci} className="py-2.5 px-3.5 text-slate-700 leading-relaxed">
                      {renderInlineMarkdown(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Unordered list (- / *)
    if (UL_ITEM_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const m = UL_ITEM_RE.exec(cur);
        if (!m) break;
        items.push(m[1]);
        i++;
      }
      nodes.push(
        <ul key={key++} className="my-4 space-y-2.5 text-base text-slate-700 leading-relaxed">
          {items.map((item, idx2) => (
            <li key={idx2} className="flex items-start gap-2.5">
              <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-teal-700 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">{renderInlineMarkdown(item)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list (1. / 2.)
    if (OL_ITEM_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const m = OL_ITEM_RE.exec(cur);
        if (!m) break;
        items.push(m[1]);
        i++;
      }
      nodes.push(
        <ol
          key={key++}
          className="my-4 space-y-2.5 text-base text-slate-700 leading-relaxed list-decimal pl-5 marker:font-mono marker:text-navy marker:font-semibold"
        >
          {items.map((item, idx2) => (
            <li key={idx2} className="pl-1">
              {renderInlineMarkdown(item)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Standard paragraph — stops cleanly before any block marker
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        cur.startsWith('```') ||
        HEADING_RE.test(cur) ||
        HR_RE.test(cur) ||
        cur.startsWith('>') ||
        UL_ITEM_RE.test(cur) ||
        OL_ITEM_RE.test(cur) ||
        (cur.startsWith('|') && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1].trim()))
      ) {
        break;
      }
      paraLines.push(cur);
      i++;
    }
    if (paraLines.length > 0) {
      nodes.push(
        <p key={key++} className="my-4 text-base text-slate-700 leading-[1.78]">
          {renderInlineMarkdown(paraLines.join(' '))}
        </p>,
      );
    }
  }

  return nodes;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export function PublicBlogView({
  slug,
  branding,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
}: PublicBlogViewProps) {
  // List state
  const [posts, setPosts] = useState<PublicBlogPostSummary[]>([]);
  const [categories, setCategories] = useState<Array<{category: string; count: number}>>([]);
  const [totalPosts, setTotalPosts] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Reader state
  const [activePost, setActivePost] = useState<PublicBlogPostSummary | null>(null);
  const [comments, setComments] = useState<BlogCommentItem[]>([]);
  const [revisions, setRevisions] = useState<BlogRevisionItem[]>([]);
  const [relatedPosts, setRelatedPosts] = useState<RelatedBlogItem[]>([]);
  const [userRating, setUserRating] = useState<number | null>(null);
  const [hoverStar, setHoverStar] = useState<number | null>(null);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [canModerateComments, setCanModerateComments] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [previewRevision, setPreviewRevision] = useState<BlogRevisionItem | null>(null);
  const [readProgress, setReadProgress] = useState(0);

  // Comment composer state
  const [commentAuthor, setCommentAuthor] = useState('');
  const [commentRole, setCommentRole] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [commentFeedback, setCommentFeedback] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (category !== 'ALL') qs.set('category', category);
      if (search.trim()) qs.set('q', search.trim());
      qs.set('page', String(page));
      qs.set('limit', '18');
      const res = await fetch(`/api/v1/public/blog?${qs.toString()}`);
      if (!res.ok) throw new Error('Unable to load clinical knowledge articles.');
      const data = (await res.json()) as {
        posts?: PublicBlogPostSummary[];
        total?: number;
        totalPages?: number;
        categories?: Array<{category: string; count: number}>;
      };
      setPosts(data.posts ?? []);
      setTotalPosts(data.total ?? (data.posts?.length ?? 0));
      setTotalPages(data.totalPages ?? 1);
      if (data.categories) setCategories(data.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load articles.');
    } finally {
      setLoading(false);
    }
  }, [category, search, page]);

  const loadSingle = useCallback(async (articleSlug: string) => {
    setLoading(true);
    setError(null);
    setPreviewRevision(null);
    setCommentFeedback(null);
    try {
      const res = await authFetch(`/api/v1/public/blog/${encodeURIComponent(articleSlug)}`);
      if (!res.ok) throw new Error('Article not found.');
      const data = (await res.json()) as {
        post?: PublicBlogPostSummary;
        comments?: BlogCommentItem[];
        revisions?: BlogRevisionItem[];
        relatedPosts?: RelatedBlogItem[];
        userRating?: number | null;
        canModerateComments?: boolean;
      };
      setActivePost(data.post ?? null);
      setComments(data.comments ?? []);
      setRevisions(data.revisions ?? []);
      setRelatedPosts(data.relatedPosts ?? []);
      setUserRating(data.userRating ?? null);
      setCanModerateComments(Boolean(data.canModerateComments));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Article not found.');
      setActivePost(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (slug) {
      void loadSingle(slug);
    } else {
      setActivePost(null);
      void loadList();
    }
  }, [slug, loadSingle, loadList]);

  useEffect(() => {
    setPage(1);
  }, [category, search]);

  // Reading progress indicator for single article
  useEffect(() => {
    if (!slug) {
      setReadProgress(0);
      return;
    }
    const onScroll = () => {
      const docEl = document.documentElement;
      const scrollable = docEl.scrollHeight - window.innerHeight;
      if (scrollable <= 0) {
        setReadProgress(0);
        return;
      }
      setReadProgress(Math.min(100, Math.max(0, Math.round((window.scrollY / scrollable) * 100))));
    };
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, [slug]);

  useEffect(() => {
    if (activePost) {
      document.title = `${activePost.title} | OPES CDMS Knowledge Hub`;
    } else if (!slug) {
      document.title = 'Clinical Forms, CDMS & Interoperability Guides (100+ Articles) | OPES CDMS';
    }
  }, [activePost, slug]);

  const canonicalUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://opeshealth.org';
    return activePost ? `${origin}/blog/${encodeURIComponent(activePost.slug)}` : `${origin}/blog`;
  }, [activePost]);

  const tocItems = useMemo(() => (activePost ? extractToc(activePost.content) : []), [activePost]);

  const articleJsonLd = useMemo(() => {
    if (!activePost) return '';
    const schema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: activePost.title,
      description: activePost.seoDescription || activePost.summary,
      keywords: activePost.seoKeywords || activePost.category,
      articleSection: activePost.category,
      version: `v${activePost.versionNumber ?? 1}`,
      datePublished: activePost.publishedAt || activePost.createdAt,
      dateModified: activePost.updatedAt,
      author: {
        '@type': 'Organization',
        name: activePost.authorName || 'OPES Editorial Team',
      },
      publisher: {
        '@type': 'Organization',
        name: branding.hospitalName || 'OPES CDMS',
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
    };
    if ((activePost.ratingCount ?? 0) > 0 && (activePost.ratingAvg ?? 0) > 0) {
      schema['aggregateRating'] = {
        '@type': 'AggregateRating',
        ratingValue: activePost.ratingAvg,
        ratingCount: activePost.ratingCount,
        bestRating: 5,
        worstRating: 1,
      };
    }
    return JSON.stringify(schema).replace(/</g, '\\u003c');
  }, [activePost, branding.hospitalName, canonicalUrl]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleRate = async (stars: number) => {
    if (!activePost || ratingBusy) return;
    setRatingBusy(true);
    try {
      const res = await authFetch(`/api/v1/public/blog/${encodeURIComponent(activePost.slug)}/rate`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({rating: stars}),
      });
      if (!res.ok) throw new Error('Could not record rating');
      const data = (await res.json()) as {ratingAvg: number; ratingCount: number; userRating: number};
      setUserRating(data.userRating);
      setActivePost((prev) =>
        prev ? {...prev, ratingAvg: data.ratingAvg, ratingCount: data.ratingCount} : prev,
      );
    } catch {
      // keep silent
    } finally {
      setRatingBusy(false);
    }
  };

  const handlePostComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!activePost || commentSubmitting) return;
    if (commentAuthor.trim().length < 2 || commentBody.trim().length < 3) {
      setCommentFeedback({kind: 'err', text: 'Please enter your name and comment.'});
      return;
    }
    setCommentSubmitting(true);
    setCommentFeedback(null);
    try {
      const res = await authFetch(`/api/v1/public/blog/${encodeURIComponent(activePost.slug)}/comments`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          authorName: commentAuthor.trim(),
          authorRole: commentRole.trim() || undefined,
          body: commentBody.trim(),
        }),
      });
      const data = (await res.json()) as {comment?: BlogCommentItem; error?: string};
      if (!res.ok || !data.comment) {
        throw new Error(data.error || 'Could not publish comment.');
      }
      setComments((prev) => [data.comment!, ...prev]);
      setCommentBody('');
      setCommentFeedback({kind: 'ok', text: 'Your comment is live.'});
    } catch (err) {
      setCommentFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not publish comment.',
      });
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleModerateComment = async (commentId: number, nextStatus: 'VISIBLE' | 'HIDDEN') => {
    try {
      const res = await authFetch(`/api/v1/admin/blog/comments/${commentId}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({status: nextStatus}),
      });
      if (!res.ok) return;
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? {...c, status: nextStatus} : c)),
      );
    } catch {
      // ignore
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    try {
      const res = await authFetch(`/api/v1/admin/blog/comments/${commentId}`, {
        method: 'DELETE',
      });
      if (!res.ok) return;
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      // ignore
    }
  };

  const featuredSpotlights = useMemo(
    () => (category === 'ALL' && !search.trim() && page === 1 ? posts.filter((p) => p.featured).slice(0, 2) : []),
    [posts, category, search, page],
  );
  const regularPosts = useMemo(() => {
    if (featuredSpotlights.length === 0) return posts;
    const spotlightIds = new Set(featuredSpotlights.map((f) => f.id));
    return posts.filter((p) => !spotlightIds.has(p.id));
  }, [posts, featuredSpotlights]);

  const encodedShareUrl = encodeURIComponent(canonicalUrl);
  const encodedShareTitle = encodeURIComponent(activePost?.title || 'OPES CDMS Clinical Guide');

  return (
    <PublicChrome
      active="blog"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      {/* Reading Progress Bar on single article */}
      {slug && activePost && (
        <div className="no-print fixed top-14 md:top-16 left-0 right-0 z-30 h-0.5 bg-slate-100">
          <div
            className="h-full bg-teal-700 transition-[width] duration-100"
            style={{width: `${readProgress}%`}}
          />
        </div>
      )}

      {articleJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{__html: articleJsonLd.replace(/</g, '\\u003c')}}
        />
      )}

      <div className="bg-white min-h-[calc(100vh-4rem)]">
        {/* ── SINGLE ARTICLE READER ─────────────────────────────────────── */}
        {slug ? (
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-8">
            <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/blog')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy hover:text-teal-800 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to All {totalPosts > 0 ? totalPosts : '100+'} Guides
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/docs')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                Open Technical Docs
              </button>
            </div>

            {loading ? (
              <div className="py-16 text-center text-sm text-slate-500">Loading publication…</div>
            ) : error || !activePost ? (
              <div className="py-16 text-center space-y-3">
                <p className="text-base font-semibold text-slate-900">{error || 'Article not found.'}</p>
                <button
                  type="button"
                  onClick={() => onNavigate('/blog')}
                  className="px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white cursor-pointer"
                >
                  Browse Knowledge Hub
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-8 items-start">
                {/* Main Editorial Monograph Column (rendered 2nd on desktop so sidebar sits cleanly on the left) */}
                <article className="min-w-0 order-1 lg:order-2">
                  <header className="pb-6 border-b border-slate-200 space-y-4">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-slate-500 tabular-nums">
                      <span className="font-semibold uppercase tracking-wider text-teal-800">
                        {activePost.category}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {activePost.readingMinutes ?? 6} min read
                      </span>
                      <span>·</span>
                      <span className="font-semibold text-navy">
                        v{activePost.versionNumber ?? 1}
                      </span>
                      {activePost.publishedAt && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            {formatDate(activePost.publishedAt)}
                          </span>
                        </>
                      )}
                      {(activePost.ratingCount ?? 0) > 0 && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                            {(activePost.ratingAvg ?? 0).toFixed(1)} ({activePost.ratingCount})
                          </span>
                        </>
                      )}
                    </div>

                    <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight">
                      {activePost.title}
                    </h1>

                    <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                      {activePost.summary}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="text-sm text-slate-600">
                        By <span className="font-semibold text-slate-900">{activePost.authorName}</span>
                        {activePost.updatedAt && (
                          <span className="text-slate-400"> · Updated {formatDate(activePost.updatedAt)}</span>
                        )}
                      </div>

                      {/* Share & Print Action Bar */}
                      <div className="no-print flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Print Article
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyLink()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          {copiedLink ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedLink ? 'Link Copied' : 'Copy Link'}
                        </button>
                        <a
                          href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedShareUrl}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-600 hover:text-navy hover:border-slate-300 whitespace-nowrap"
                          title="Share on LinkedIn"
                        >
                          LinkedIn
                        </a>
                        <a
                          href={`https://twitter.com/intent/tweet?text=${encodedShareTitle}&url=${encodedShareUrl}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-600 hover:text-navy hover:border-slate-300 whitespace-nowrap"
                          title="Share on X"
                        >
                          X
                        </a>
                        <a
                          href={`https://wa.me/?text=${encodedShareTitle}%20${encodedShareUrl}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-600 hover:text-navy hover:border-slate-300 whitespace-nowrap"
                          title="Share on WhatsApp"
                        >
                          WhatsApp
                        </a>
                        <a
                          href={`mailto:?subject=${encodedShareTitle}&body=${encodedShareUrl}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-600 hover:text-navy hover:border-slate-300 whitespace-nowrap"
                          title="Share via Email"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>

                    {/* Print-only Verification & QR Strip */}
                    <div className="hidden print:flex items-center justify-between gap-4 pt-3 border-t border-slate-300">
                      <div className="text-xs font-mono text-slate-700 space-y-0.5">
                        <div className="font-bold text-slate-900">
                          {branding.hospitalName} · OPES CDMS Knowledge Publication
                        </div>
                        <div>Canonical URL: {canonicalUrl}</div>
                        <div>
                          Version: v{activePost.versionNumber ?? 1} · SHA-256: {(activePost.contentHash || '').slice(0, 18)}
                        </div>
                      </div>
                      <ClinicalQrCode value={canonicalUrl} size={76} />
                    </div>
                  </header>

                  {/* Main Markdown Prose */}
                  <div className="py-4 max-w-none">{renderMarkdownBlocks(activePost.content)}</div>

                  {/* Related OPES Clinical Forms Strip */}
                  {activePost.relatedFormCodes && activePost.relatedFormCodes.length > 0 && (
                    <section className="no-print mt-8 p-5 rounded-md border border-slate-200 bg-slate-50/70 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <FileText className="w-4 h-4 text-teal-700" />
                        Related OPES CDMS Master Clinical Templates
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600">
                        Inspect and launch the ready-to-use hospital templates referenced in this guide directly inside the OPES Forms Directory:
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {activePost.relatedFormCodes.map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() => onNavigate(`/directory?q=${encodeURIComponent(code)}`)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white font-mono text-xs font-semibold text-navy hover:border-navy cursor-pointer"
                          >
                            {code}
                            <ArrowRight className="w-3 h-3 text-teal-700" />
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Interactive 5-Star Reader Rating */}
                  <section className="no-print mt-10 pt-8 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-slate-900">
                        Rate this Clinical Guide
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600">
                        {userRating
                          ? `You rated this guide ${userRating} out of 5 stars. Click any star to update.`
                          : 'Was this clinical documentation guide helpful to your hospital team?'}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div
                        className="inline-flex items-center gap-1"
                        onMouseLeave={() => setHoverStar(null)}
                        role="radiogroup"
                        aria-label="Rate this article from 1 to 5 stars"
                      >
                        {[1, 2, 3, 4, 5].map((star) => {
                          const active = (hoverStar ?? userRating ?? 0) >= star;
                          return (
                            <button
                              key={star}
                              type="button"
                              disabled={ratingBusy}
                              onMouseEnter={() => setHoverStar(star)}
                              onClick={() => void handleRate(star)}
                              aria-label={`Rate ${star} out of 5 stars`}
                              className="p-1 cursor-pointer disabled:opacity-50"
                            >
                              <Star
                                className={`w-6 h-6 transition-colors ${
                                  active
                                    ? 'fill-amber-400 text-amber-500'
                                    : 'text-slate-300 hover:text-amber-400'
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-600">
                        {(activePost.ratingCount ?? 0) > 0
                          ? `${(activePost.ratingAvg ?? 0).toFixed(1)} / 5 (${activePost.ratingCount})`
                          : 'Be the first to rate'}
                      </div>
                    </div>
                  </section>

                  {/* Instant Reader & Clinician Comments */}
                  <section className="no-print mt-10 pt-8 border-t border-slate-200 space-y-6">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-xl font-bold text-slate-900 inline-flex items-center gap-2">
                        <MessageSquare className="w-5 h-5 text-navy" />
                        Discussion &amp; Peer Notes ({comments.length})
                      </h2>
                      {canModerateComments && (
                        <span className="text-xs font-mono text-teal-800 font-semibold">
                          Admin Moderation Active
                        </span>
                      )}
                    </div>

                    {/* Instant Comment Composer */}
                    <form
                      onSubmit={(e) => void handlePostComment(e)}
                      className="rounded-md border border-slate-200 bg-white p-4 sm:p-5 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="blog-comment-name" className="block text-xs font-semibold text-slate-700 mb-1">
                            Your Name *
                          </label>
                          <input
                            id="blog-comment-name"
                            type="text"
                            required
                            maxLength={120}
                            value={commentAuthor}
                            onChange={(e) => setCommentAuthor(e.target.value)}
                            placeholder="Dr. Grace Okafor / HIM Officer"
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-navy focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="blog-comment-role" className="block text-xs font-semibold text-slate-700 mb-1">
                            Role or Hospital (Optional)
                          </label>
                          <input
                            id="blog-comment-role"
                            type="text"
                            maxLength={120}
                            value={commentRole}
                            onChange={(e) => setCommentRole(e.target.value)}
                            placeholder="Chief Medical Officer, Regional General"
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-navy focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="blog-comment-body" className="block text-xs font-semibold text-slate-700 mb-1">
                          Comment or Implementation Question *
                        </label>
                        <textarea
                          id="blog-comment-body"
                          required
                          rows={3}
                          maxLength={2000}
                          value={commentBody}
                          onChange={(e) => setCommentBody(e.target.value)}
                          placeholder="Share how your hospital handles this form workflow or ask a standards question..."
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-navy focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-slate-500">
                          Comments publish instantly. Rate-limited &amp; moderated for clinical professionalism.
                        </div>
                        <button
                          type="submit"
                          disabled={commentSubmitting}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {commentSubmitting ? 'Publishing…' : 'Post Comment'}
                        </button>
                      </div>
                      {commentFeedback && (
                        <div
                          className={`text-xs font-medium ${
                            commentFeedback.kind === 'ok' ? 'text-teal-800' : 'text-red-700'
                          }`}
                        >
                          {commentFeedback.text}
                        </div>
                      )}
                    </form>

                    {/* Comments Feed */}
                    {comments.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        No comments yet. Start the discussion with your clinical or HIM perspective.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                        {comments.map((c) => {
                          const isHidden = c.status === 'HIDDEN';
                          return (
                            <div
                              key={c.id}
                              className={`py-4 space-y-1.5 ${isHidden ? 'opacity-60 bg-slate-50/70 px-3' : ''}`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                                  <span className="font-bold text-slate-900">{c.authorName}</span>
                                  {c.isVerifiedStaff && (
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800">
                                      <BadgeCheck className="w-3.5 h-3.5 text-teal-700" />
                                      Verified Clinician
                                    </span>
                                  )}
                                  {c.authorRole && (
                                    <span className="text-xs text-slate-500">· {c.authorRole}</span>
                                  )}
                                  <span className="text-xs font-mono text-slate-400">
                                    · {formatDate(c.createdAt)}
                                  </span>
                                  {isHidden && (
                                    <span className="text-xs font-mono font-semibold text-amber-800">
                                      · HIDDEN BY ADMIN
                                    </span>
                                  )}
                                </div>

                                {canModerateComments && (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleModerateComment(c.id, isHidden ? 'VISIBLE' : 'HIDDEN')
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                    >
                                      {isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                                      {isHidden ? 'Restore' : 'Hide'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteComment(c.id)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-red-200 bg-white text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      Delete
                                    </button>
                                  </div>
                                )}
                              </div>
                              <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
                                {c.body}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Related Articles */}
                  {relatedPosts.length > 0 && (
                    <section className="no-print mt-12 pt-8 border-t border-slate-200 space-y-4">
                      <h2 className="font-display text-lg font-bold text-slate-900">
                        More in {activePost.category}
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {relatedPosts.map((rel) => (
                          <button
                            key={rel.id}
                            type="button"
                            onClick={() => onNavigate(`/blog/${encodeURIComponent(rel.slug)}`)}
                            className="text-left p-4 rounded-md border border-slate-200 bg-white hover:border-navy transition-colors space-y-1.5 cursor-pointer"
                          >
                            <div className="text-xs font-mono text-slate-500 tabular-nums">
                              {rel.readingMinutes} min · v{rel.versionNumber}
                              {rel.ratingCount > 0 ? ` · ★ ${rel.ratingAvg.toFixed(1)}` : ''}
                            </div>
                            <div className="text-sm font-bold text-slate-900 leading-snug">
                              {rel.title}
                            </div>
                            <p className="text-xs text-slate-600 line-clamp-2">{rel.summary}</p>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </article>

                {/* Left Sticky Sidebar (TOC + Embedded Article QR + Version & Edit History + Reference Links) */}
                <aside className="no-print order-2 lg:order-1 lg:sticky lg:top-20 space-y-5">
                  {/* Embedded Article QR Code Card */}
                  <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider font-semibold text-navy">
                      <QrCode className="w-4 h-4 text-teal-700" />
                      Verified Article QR Code
                    </div>
                    <div className="flex items-center gap-3.5">
                      <ClinicalQrCode value={canonicalUrl} size={108} className="shrink-0" />
                      <div className="min-w-0 space-y-1 text-xs text-slate-600">
                        <div className="font-semibold text-slate-900">Scan to open or cite</div>
                        <p className="leading-snug">
                          Permanent canonical link embedded automatically on printed copies.
                        </p>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums truncate">
                          v{activePost.versionNumber ?? 1} · {(activePost.contentHash || '').slice(0, 12)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* On This Page TOC */}
                  {tocItems.length > 0 && (
                    <div className="rounded-md border border-slate-200 bg-white p-4 space-y-2.5">
                      <div className="text-xs font-mono uppercase tracking-wider font-semibold text-slate-500">
                        On This Page
                      </div>
                      <ul className="space-y-1.5">
                        {tocItems.map((item) => (
                          <li key={item.id}>
                            <a
                              href={`#${item.id}`}
                              className="block text-xs text-slate-700 hover:text-navy leading-snug"
                            >
                              {item.text}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Version & Edit History Card */}
                  <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider font-semibold text-navy">
                        <History className="w-4 h-4 text-teal-700" />
                        Version &amp; Edit History
                      </div>
                      <span className="font-mono text-xs font-bold text-navy tabular-nums">
                        v{activePost.versionNumber ?? 1}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Last Verified:</span>
                        <span className="font-mono text-slate-800">{formatDate(activePost.updatedAt)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">SHA-256 Digest:</span>
                        <span className="font-mono text-[11px] text-slate-700 truncate max-w-[140px]">
                          {(activePost.contentHash || '').slice(0, 14)}…
                        </span>
                      </div>
                    </div>

                    {revisions.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setHistoryExpanded((v) => !v)}
                          className="w-full inline-flex items-center justify-between px-3 py-1.5 rounded-md border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <span>View {revisions.length} Revision{revisions.length === 1 ? '' : 's'}</span>
                          {historyExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>

                        {historyExpanded && (
                          <ol className="space-y-2.5 pt-1 max-h-64 overflow-y-auto">
                            {revisions.map((rev) => (
                              <li
                                key={rev.id}
                                className="p-2.5 rounded-md border border-slate-100 bg-slate-50/70 space-y-1 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2 font-mono">
                                  <span className="font-bold text-navy">v{rev.versionNumber}</span>
                                  <span className="text-[11px] text-slate-500">{formatDate(rev.createdAt)}</span>
                                </div>
                                <div className="text-slate-800 font-medium leading-snug">
                                  {rev.changeSummary}
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                  <span className="truncate">{rev.editorName}</span>
                                  <button
                                    type="button"
                                    onClick={() => setPreviewRevision(rev)}
                                    className="font-semibold text-teal-800 hover:underline shrink-0 cursor-pointer"
                                  >
                                    Inspect
                                  </button>
                                </div>
                              </li>
                            ))}
                          </ol>
                        )}
                      </>
                    )}
                  </div>

                  {/* Quick Platform Cross-Links */}
                  <div className="rounded-md border border-slate-200 bg-white p-4 space-y-2.5">
                    <div className="text-xs font-semibold text-slate-500">
                      Platform Reference
                    </div>
                    <div className="space-y-1 text-xs">
                      {[
                        {label: 'What Is OPES CDMS?', path: '/what-is-opes-cdms', icon: Info, color: 'text-sky-700'},
                        {label: 'EMR / IHIS Forms API', path: '/developers', icon: Code2, color: 'text-cyan-700'},
                        {label: 'Clinical Color Coding', path: '/color-coding', icon: Palette, color: 'text-red-600'},
                        {label: 'Proposed Lab Ranges', path: '/lab-ranges', icon: FlaskConical, color: 'text-cyan-700'},
                        {label: 'FAQ Answer Hub', path: '/faq', icon: HelpCircle, color: 'text-indigo-600'},
                      ].map((link) => {
                        const Icon = link.icon;
                        return (
                          <button
                            key={link.path}
                            type="button"
                            onClick={() => onNavigate(link.path)}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-start font-medium text-slate-700 hover:bg-slate-50 hover:text-navy cursor-pointer"
                          >
                            <Icon className={`w-3.5 h-3.5 shrink-0 ${link.color}`} />
                            <span className="truncate">{link.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('/get-started')}
                      className="w-full mt-1 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                    >
                      Launch Hospital Workspace
                    </button>
                  </div>
                </aside>
              </div>
            )}
          </div>
        ) : (
          /* ── BLOG INDEX (LEFT SIDEBAR + 100+ SEO ARTICLES) ─── */
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10">
            <div className="grid grid-cols-1 lg:grid-cols-[276px_minmax(0,1fr)] gap-8 items-start">
              {/* Left Sticky Sidebar */}
              <aside className="no-print lg:sticky lg:top-20 space-y-5">
                {/* Search Box */}
                <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
                  <div className="text-xs font-semibold text-slate-500">
                    Search Knowledge Hub
                  </div>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search FHIR, Malaria, API, QR..."
                      className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="Clear blog search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500">
                    Showing {posts.length} of {totalPosts} guides · Page {page}/{totalPages}
                  </div>
                </div>

                {/* Vertical Category Pillars */}
                <div className="rounded-md border border-slate-200 bg-white p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-500 px-1">
                    Topic Pillars
                  </div>
                  <nav aria-label="Blog topic pillars" className="space-y-0.5 max-h-[420px] overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => setCategory('ALL')}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-start text-xs transition-colors cursor-pointer ${
                        category === 'ALL'
                          ? 'bg-navy text-white font-semibold'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-navy font-medium'
                      }`}
                    >
                      <span className="truncate">All Pillars</span>
                      <span className={`font-mono tabular-nums text-[11px] ${category === 'ALL' ? 'text-teal-200' : 'text-slate-400'}`}>
                        {categories.reduce((acc, c) => acc + c.count, 0) || totalPosts}
                      </span>
                    </button>
                    {categories.map((cat) => {
                      const active = category === cat.category;
                      return (
                        <button
                          key={cat.category}
                          type="button"
                          onClick={() => setCategory(cat.category)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-start text-xs transition-colors cursor-pointer ${
                            active
                              ? 'bg-navy text-white font-semibold'
                              : 'text-slate-700 hover:bg-slate-100 hover:text-navy font-medium'
                          }`}
                        >
                          <span className="truncate">{cat.category}</span>
                          <span className={`font-mono tabular-nums text-[11px] ${active ? 'text-teal-200' : 'text-slate-400'}`}>
                            {cat.count}
                          </span>
                        </button>
                      );
                    })}
                  </nav>
                </div>

                {/* Platform Reference Links */}
                <div className="rounded-md border border-slate-200 bg-white p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-500 px-1">
                    Essential Platform Guides
                  </div>
                  <div className="space-y-1 text-xs">
                    {[
                      {label: 'What Is OPES CDMS?', path: '/what-is-opes-cdms', icon: Info, color: 'text-sky-700'},
                      {label: 'EMR / IHIS Forms API', path: '/developers', icon: Code2, color: 'text-cyan-700'},
                      {label: 'Clinical Color Coding', path: '/color-coding', icon: Palette, color: 'text-red-600'},
                      {label: 'Proposed Lab Ranges', path: '/lab-ranges', icon: FlaskConical, color: 'text-cyan-700'},
                      {label: 'FAQ Answer Hub', path: '/faq', icon: HelpCircle, color: 'text-indigo-600'},
                    ].map((link) => {
                      const Icon = link.icon;
                      return (
                        <button
                          key={link.path}
                          type="button"
                          onClick={() => onNavigate(link.path)}
                          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-start font-medium text-slate-700 hover:bg-slate-50 hover:text-navy cursor-pointer"
                        >
                          <Icon className={`w-3.5 h-3.5 shrink-0 ${link.color}`} />
                          <span className="truncate">{link.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </aside>

              {/* Main Articles Stream */}
              <div className="min-w-0 space-y-7">
                <header className="pb-6 border-b border-slate-200 flex flex-col xl:flex-row xl:items-end justify-between gap-5">
                  <div className="space-y-2 max-w-3xl">
                    <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                      OPES CDMS Knowledge Authority · {totalPosts || 100} Peer-Reviewed Guides
                    </div>
                    <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
                      Clinical Forms, CDMS &amp; Healthcare Interoperability Library
                    </h1>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      Deep implementation playbooks covering CDMS vs. EMR architecture, clinical forms APIs, WHO IDSR outbreak forms, ISO 216 certificate QR security, HL7 FHIR R4, HIPAA/JCI accreditation, and 20-language bedside operations.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onNavigate('/what-is-opes-cdms')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5 text-sky-700" />
                      What Is OPES CDMS?
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/directory')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-teal-300" />
                      Browse Clinical Forms
                    </button>
                  </div>
                </header>

            {loading ? (
              <div className="py-16 text-center text-sm text-slate-500">Loading knowledge library…</div>
            ) : error ? (
              <div className="py-12 text-center text-sm text-red-700">{error}</div>
            ) : posts.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <p className="text-base font-semibold text-slate-800">No articles match your filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('ALL');
                    setSearch('');
                  }}
                  className="text-sm font-semibold text-navy underline cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                {/* Featured Lead Pillar Spotlights */}
                {featuredSpotlights.length > 0 && (
                  <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {featuredSpotlights.map((post) => (
                      <article
                        key={post.id}
                        onClick={() => onNavigate(`/blog/${encodeURIComponent(post.slug)}`)}
                        className="group p-6 rounded-md border border-slate-200 bg-white hover:border-navy transition-all cursor-pointer flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs font-mono text-slate-500 tabular-nums">
                            <span className="font-semibold uppercase tracking-wider text-teal-800">
                              Featured Pillar · {post.category}
                            </span>
                            <span>·</span>
                            <span>{post.readingMinutes ?? 6} min</span>
                            <span>·</span>
                            <span>v{post.versionNumber ?? 1}</span>
                          </div>
                          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 group-hover:text-navy leading-snug">
                            {post.title}
                          </h2>
                          <p className="text-sm sm:text-base text-slate-600 leading-relaxed line-clamp-3">
                            {post.summary}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
                          <span>
                            {post.authorName}
                            {(post.ratingCount ?? 0) > 0 ? ` · ★ ${(post.ratingAvg ?? 0).toFixed(1)}` : ''}
                            {(post.commentCount ?? 0) > 0 ? ` · ${post.commentCount} comments` : ''}
                          </span>
                          <span className="inline-flex items-center gap-1 font-sans font-semibold text-navy group-hover:text-teal-800">
                            Read Guide <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </article>
                    ))}
                  </section>
                )}

                {/* Responsive Article Grid */}
                <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {regularPosts.map((post) => (
                    <article
                      key={post.id}
                      onClick={() => onNavigate(`/blog/${encodeURIComponent(post.slug)}`)}
                      className="group p-5 rounded-md border border-slate-200 bg-white hover:border-navy transition-all cursor-pointer flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs font-mono text-slate-500 tabular-nums">
                          <span className="font-semibold text-teal-800 truncate max-w-[190px]">
                            {post.category}
                          </span>
                          <span>·</span>
                          <span>{post.readingMinutes ?? 6} min</span>
                          <span>·</span>
                          <span>v{post.versionNumber ?? 1}</span>
                        </div>
                        <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 group-hover:text-navy leading-snug">
                          {post.title}
                        </h3>
                        <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                          {post.summary}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs font-mono text-slate-500 tabular-nums">
                        <span className="truncate">
                          {formatDate(post.publishedAt)}
                          {(post.ratingCount ?? 0) > 0 ? ` · ★ ${(post.ratingAvg ?? 0).toFixed(1)}` : ''}
                          {(post.commentCount ?? 0) > 0 ? ` · ${post.commentCount} msg` : ''}
                        </span>
                        <span className="font-sans font-semibold text-navy shrink-0">Read →</span>
                      </div>
                    </article>
                  ))}
                </section>

                {/* Pagination Controls */}
                {totalPages > 1 && (
                  <nav
                    aria-label="Blog pagination"
                    className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => {
                        setPage((p) => Math.max(1, p - 1));
                        window.scrollTo({top: 0, behavior: 'smooth'});
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Previous
                    </button>

                    <div className="text-xs font-mono tabular-nums text-slate-600">
                      Page {page} of {totalPages}
                    </div>

                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => {
                        setPage((p) => Math.min(totalPages, p + 1));
                        window.scrollTo({top: 0, behavior: 'smooth'});
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      Next
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </nav>
                )}
              </div>
            )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Historical Revision Snapshot Modal */}
      {previewRevision && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Revision v${previewRevision.versionNumber} snapshot`}
        >
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col bg-white border border-slate-200 rounded-md shadow-2xl overflow-hidden">
            <header className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <div className="font-mono text-xs font-bold text-teal-800">
                  Revision Snapshot · v{previewRevision.versionNumber} · {formatDate(previewRevision.createdAt)}
                </div>
                <div className="text-sm font-bold text-slate-900">{previewRevision.title}</div>
                <div className="text-xs text-slate-500">
                  Editor: {previewRevision.editorName} · Change: {previewRevision.changeSummary}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRevision(null)}
                className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                aria-label="Close snapshot"
              >
                <X className="w-4 h-4" />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto p-5">
              <div className="mb-3 font-mono text-[11px] text-slate-500 break-all">
                SHA-256: {previewRevision.contentHash}
              </div>
              {renderMarkdownBlocks(previewRevision.content)}
            </div>
          </div>
        </div>
      )}
    </PublicChrome>
  );
}
