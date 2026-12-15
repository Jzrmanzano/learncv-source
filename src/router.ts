import { computed, ref } from 'vue';

// A tiny hash router: #/  #/lab/edges  #/models/object-detection
// Hash links work on any static host and need no server setup.
const hash = ref(location.hash);
const sectionOf = (h: string) => h.replace(/^#\/?/, '').split('/')[0];
addEventListener('hashchange', () => {
  // Switching lessons keeps your place, since the lab bench looks the same.
  // A new section or a new article starts at the top.
  const next = sectionOf(location.hash);
  if (sectionOf(hash.value) !== next || next === 'models') scrollTo(0, 0);
  hash.value = location.hash;
});

export const route = computed(() => {
  const [section = '', id = ''] = hash.value.replace(/^#\/?/, '').split('/');
  return { section, id };
});

export const link = (section = '', id = '') => `#/${[section, id].filter(Boolean).join('/')}`;
