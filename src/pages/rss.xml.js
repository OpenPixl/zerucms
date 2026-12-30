import rss from '@astrojs/rss';
import { getAllNews } from '../lib/news';
import { association } from '../lib/association';
import { sansCourriels } from '../lib/coordonnees-masquees';
import { site } from '../config/site';

export async function GET(context) {
	const articles = await getAllNews();

	return rss({
		title: `Actualités · ${association.name}`,
		description: `Les dernières actualités de l'association ${association.name}.`,
		site: context.site,
		// Liens sans « / » final, comme l'adresse canonique des pages (trailingSlash: 'never').
		trailingSlash: false,
		items: articles.map((article) => ({
			title: article.title,
			// Le flux est lu tel quel par les robots : pas d'adresse e-mail en clair.
			description: site.confidentialite.masquer && article.excerpt ? sansCourriels(article.excerpt) : article.excerpt,
			pubDate: new Date(article.publishAt),
			link: article.href,
			categories: article.tag ? [article.tag] : [],
		})),
	});
}
