import { MetadataRoute } from 'next';

// El listado se ve sin sesión, pero no debe aparecer en buscadores
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
