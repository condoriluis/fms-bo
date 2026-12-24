import { MetadataRoute } from 'next';

// Aplicación privada: no debe aparecer en buscadores
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
