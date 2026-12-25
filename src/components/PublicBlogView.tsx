import {useEffect, useState} from 'react';
import {ArrowLeft, ArrowRight, Calendar, Newspaper, Search, User} from 'lucide-react';
import type {HospitalBranding} from '../shared/types.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {PublicChrome} from './PublicChrome.tsx';

interface PublicBlogPost {
  id: number;
  slug: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  authorName: string;
  seoDescription: string;
  publishedAt: string | null;
  createdAt: string;
}

interface PublicBlogViewProps {
  slug?: string | null;
  branding?: HospitalBranding;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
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
  const {t, primaryLang} = useLanguage();
  const [posts, setPosts] = useState<PublicBlogPost[]>([]);
  const [article, setArticle] = useState<PublicBlogPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQ, setSearchQ] = useState('');
  const [category, setCategory] = useState('ALL');
  const [error, setError] = useState<string | null>(null);
  const dateLocale = primaryLang === 'pcm' ? 'en-NG' : primaryLang === 'arz' ? 'ar-EG' : primaryLang;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    if (slug) {
      fetch(`/api/v1/public/blog/${encodeURIComponent(slug)}`)
        .then(async (r) => {
          if (!r.ok) throw new Error('Article not found.');
          return (await r.json()) as {post: PublicBlogPost};
        })
        .then((data) => {
          if (!active) return;
          setArticle(data.post);
          document.title = `${data.post.title} — OPES CDMS Blog`;
        })
        .catch((err) => {
          if (!active) return;
          setArticle(null);
          setError(err instanceof Error ? err.message : 'Unable to load article.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      setArticle(null);
      document.title = 'Clinical Governance & Hospital DMS Blog | OPES CDMS';
      const params = new URLSearchParams();
      if (category !== 'ALL') params.set('category', category);
      if (searchQ.trim()) params.set('q', searchQ.trim());
      fetch(`/api/v1/public/blog?${params.toString()}`)
        .then(async (r) => {
          if (!r.ok) throw new Error('Unable to load blog posts.');
          return (await r.json()) as {posts: PublicBlogPost[]};
        })
        .then((data) => {
          if (!active) return;
          setPosts(data.posts);
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Failed to load blog.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [slug, category, searchQ]);

  const categories = [
    'ALL',
    'Clinical Governance',
    'Patient Experience',
    'Compliance & Security',
    'Hospital Operations',
    'Product Updates',
  ];

  const renderArticleContent = (content: string) => {
    const blocks = content.split(/\n{2,}/);
    return blocks.map((block, i) => {
      const trimmed = block.trim();
      if (!trimmed) return null;
      if (trimmed.startsWith('## ')) {
        return (
          <h2 key={i} className="font-display text-xl font-bold text-[#0F2942] pt-4">
            {trimmed.slice(3)}
          </h2>
        );
      }
      if (trimmed.startsWith('### ')) {
        return (
          <h3 key={i} className="font-display text-lg font-bold text-[#0F2942] pt-3">
            {trimmed.slice(4)}
          </h3>
        );
      }
      const lines = trimmed.split('\n');
      if (lines.every((l) => /^\d+\.\s+/.test(l.trim()) || /^[-*]\s+/.test(l.trim()))) {
        return (
          <ul key={i} className="list-disc pl-5 space-y-1.5 text-slate-700 leading-relaxed">
            {lines.map((l, j) => (
              <li key={j}>{l.replace(/^(\d+\.|[-*])\s+/, '')}</li>
            ))}
          </ul>
        );
      }
      return (
        <p key={i} className="text-slate-700 leading-relaxed">
          {trimmed}
        </p>
      );
    });
  };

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
      {slug ? (
        <article className="max-w-[780px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
          <button
            type="button"
            onClick={() => onNavigate('/blog')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F2942] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            {t('blog.backToBlog')}
          </button>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-md p-8 text-sm text-slate-500">
              {t('blog.loading')}
            </div>
          ) : error || !article ? (
            <div className="bg-white border border-slate-200 rounded-md p-8 text-sm text-slate-600 space-y-3">
              <p>{error || t('blog.notFound')}</p>
              <button
                type="button"
                onClick={() => onNavigate('/blog')}
                className="text-xs font-semibold text-[#0F2942] underline cursor-pointer"
              >
                {t('blog.backToBlog')}
              </button>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-md p-6 sm:p-10 space-y-6">
              <header className="space-y-3 border-b border-slate-100 pb-6">
                <div className="text-xs font-semibold text-blue-700">{article.category}</div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2942] tracking-tight leading-tight">
                  {article.title}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{article.summary}</p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    {article.authorName}
                  </span>
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    {new Date(article.publishedAt || article.createdAt).toLocaleDateString(dateLocale, {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </span>
                </div>
              </header>
              <div className="space-y-4 text-[15px]">{renderArticleContent(article.content)}</div>
              <footer className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('/directory')}
                  className="h-10 px-4 rounded-md bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#173A5C] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {t('site.browseForms')}
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/blog')}
                  className="text-xs font-medium text-slate-600 hover:text-[#0F2942] cursor-pointer"
                >
                  {t('blog.backToBlog')}
                </button>
              </footer>
            </div>
          )}
        </article>
      ) : (
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-8">
          <header className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
              <Newspaper className="w-4 h-4" />
              <span>OPES CDMS</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#0F2942] tracking-tight">
              {t('blog.title')}
            </h1>
            <p className="text-sm sm:text-base text-slate-600">
              {t('blog.subtitle')}
            </p>
          </header>

          <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={t('blog.searchPlaceholder')}
                className="w-full h-10 ps-9 pe-3 rounded-md border border-slate-300 text-xs text-slate-900 focus:border-[#0F2942] focus:outline-none"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c === 'ALL' ? t('blog.allCategories') : c}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="bg-white border border-slate-200 rounded-md p-6 h-56 animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="bg-white border border-slate-200 rounded-md p-8 text-sm text-red-700">{error}</div>
          ) : posts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-md p-10 text-center text-sm text-slate-500">
              {t('blog.empty')}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {posts.map((post) => (
                <article
                  key={post.id}
                  onClick={() => onNavigate(`/blog/${encodeURIComponent(post.slug)}`)}
                  className="bg-white border border-slate-200 hover:border-[#0F2942] rounded-md p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer"
                >
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-blue-700">{post.category}</div>
                    <h2 className="font-display text-lg font-bold text-[#0F2942] leading-snug">
                      {post.title}
                    </h2>
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">{post.summary}</p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span className="truncate">{post.authorName}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#0F2942] shrink-0">
                      {t('blog.readArticle')} <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </PublicChrome>
  );
}
