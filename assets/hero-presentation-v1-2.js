                                                                         

const HERO_SELECTOR = '.home-hero, .page-hero, .review-hero-v2'
const PERIODS = [
  ['回头看见走过的星光', 'week'],
  ['把散落的日子连成星座', 'month'],
  ['看见作品生长的方向', 'quarter'],
  ['在更长的时间里看见自己', 'half'],
  ['为这一年的坚持命名', 'year'],
]         

export function loadHeroImage(url        , timeoutMs = 6500)                   {
  return new Promise((resolve) => {
    if (!url) { resolve(false); return }
    const img = new Image()
    let isSettled = false
    const finish = (success         ) => {
      if (isSettled) return
      isSettled = true
      clearTimeout(timeout)
      img.onload = null
      img.onerror = null
      resolve(success)
    }
    const timeout = setTimeout(() => finish(false), timeoutMs)
    img.onerror = () => finish(false)
    img.onload = () => {
      if (typeof img.decode !== 'function') { finish(true); return }
      // A successful load alone is not sufficient for decoded artwork on mobile.
      void img.decode().then(() => finish(true), () => finish(false))
    }
    img.src = url
  })
}

export function installHeroPresentation(files           ) {
  const app = document.getElementById('root')
  if (!app) return
  const root = document.documentElement
  root.classList.add('hero-assets-managed')
  root.dataset.heroCoordinatorStarted = 'true'
  root.classList.remove('fixed-home-art', 'fixed-hero-art')

  const cache = new Map                          ()
  const prepared = new WeakMap                     ()

  function preload(url        ) {
    if (!cache.has(url)) cache.set(url, loadHeroImage(url))
    return cache.get(url) 
  }

  function syncReviewPeriod(hero             ) {
    if (!hero.classList.contains('review-hero-v2')) return
    const subtitle = hero.querySelector('.review-hero-subtitle')?.textContent?.replace(/\s/g, '')
    const period = PERIODS.find(([label]) => label === subtitle)?.[1]
    if (!period) return
    for (const [, key] of PERIODS) hero.classList.toggle(`log-period-${key}`, key === period)
    // The test build keeps its original DOM and only uses our graphic layer.
    if (hero.dataset.heroState === 'ready') hero.querySelector('h1')?.setAttribute('aria-label', '航行日志')
  }

  function inspect() {
    const hero = app .querySelector             (HERO_SELECTOR)
    if (!hero) return
    syncReviewPeriod(hero)
    const background = /^url\((["']?)(.*?)\1\)$/.exec(hero.style.backgroundImage)?.[2] ?? ''
    const isHome = hero.classList.contains('home-hero')
    const key = (isHome ? 'home:' : 'section:') + background
    if (prepared.get(hero) === key) return
    delete hero.dataset.heroState
    hero.setAttribute('aria-busy', 'true')
    prepared.set(hero, key)
    const assets = isHome ? files.home : files.sections
    void Promise.all([background, ...assets].map(preload)).then((results) => {
      if (!hero.isConnected || prepared.get(hero) !== key) return
      const ready = results.every(Boolean)
      root.classList.toggle(isHome ? 'fixed-home-art' : 'fixed-hero-art', ready)
      hero.dataset.heroState = ready ? 'ready' : 'fallback'
      hero.removeAttribute('aria-busy')
      syncReviewPeriod(hero)
    })
  }

  new MutationObserver(inspect).observe(app, { subtree: true, childList: true, characterData: true })
  inspect()
}

const url=(f)=>new URL('./hero-lettering/'+f,import.meta.url).href;
installHeroPresentation({
 home:['ink-caption.webp','ref-lettering.webp'].map(url),
 sections:['hero-headings-atlas.webp','project-copy-atlas.webp','original-copy-atlas.webp','review-copy-atlas.webp','pen-tail.svg'].map(url)
});
