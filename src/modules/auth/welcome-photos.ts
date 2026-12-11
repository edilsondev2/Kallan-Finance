import shopping from '@/assets/access-shopping-elegant.jpg.asset.json';
import florist from '@/assets/access-florist.jpg.asset.json';
import seaside from '@/assets/access-seaside.jpg.asset.json';

export const welcomePhotos = [
  { src: shopping.url, alt: 'Homem saindo de uma loja em uma rua arborizada', position: 'portrait' },
  { src: florist.url, alt: 'Empreendedora preparando um buquê na sua floricultura', position: 'business' },
  { src: seaside.url, alt: 'Homem consultando o celular em um calçadão à beira-mar', position: 'together' },
] as const;