<script setup lang="ts">
import { useMessages } from '../i18n/useMessages.ts'
import { routeHref } from '../lib/hashRoute.ts'

const words = useMessages().home

const destinations = [
    { href: routeHref({ page: 'compare', view: 'table' }), icon: '▦', ...words.compare },
    { href: routeHref({ page: 'compare', view: 'radar' }), icon: '◎', ...words.radar },
    { href: routeHref({ page: 'measure' }), icon: '◉', ...words.measure },
    { href: routeHref({ page: 'submit', measure: null }), icon: '＋', ...words.submit },
    { href: routeHref({ page: 'method', section: null }), icon: '?', ...words.method },
] as const
</script>

<template>
    <div>
        <div class="hero">
            <h1>{{ words.heading }}</h1>
            <p class="muted">
                {{ words.intro }}
            </p>
        </div>
        <div class="destinations">
            <a
                v-for="destination in destinations"
                :key="destination.href"
                class="destination"
                :href="destination.href"
            >
                <span
                    class="icon"
                    aria-hidden="true"
                >{{ destination.icon }}</span>
                <b>{{ destination.title }}</b>
                <span class="muted">{{ destination.text }}</span>
            </a>
        </div>
    </div>
</template>

<style scoped>
.hero {
  max-width: 760px;
  margin: 30px auto 0;
  text-align: center;
}
.hero h1 {
  font-size: clamp(26px, 5vw, 34px);
}
.hero p {
  font-size: 17px;
}
.destinations {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
  margin-top: 28px;
}
.destination {
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 20px;
  color: var(--text);
  text-decoration: none;
}
.destination:hover,
.destination:focus-visible {
  border-color: var(--accent);
}
.destination b {
  font-size: 18px;
}
.icon {
  font-size: 26px;
  color: var(--accent);
}
</style>
