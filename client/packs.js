// What each country sees on the same 40 spaces. Streets run from the modest to
// the most coveted, matching the price order of the board.
const E = (code, lang, currency, rate, city, streets, stations) => ({ code, lang, currency, rate, city, streets: streets.split('|'), stations: stations.split('|') });
export const PACKS = Object.fromEntries([
  E('PT', 'pt', 'EUR', 1, 'Portugal', 'Estrada de Chelas|Rua do Vale Formoso|Estrada de Benfica|Rua da Palma|Avenida Almirante Reis|Rua de Cedofeita|Rua do Almada|Rua das Flores|Avenida de Roma|Rua Ferreira Borges|Avenida da República|Avenida da Boavista|Rua de Santa Catarina|Avenida dos Aliados|Rua da Junqueira|Rua de São Bento|Rua Castilho|Rua do Ouro|Rossio|Rua Garrett|Avenida da Liberdade|Rua Augusta', 'Santa Apolónia|Campanhã|São Bento|Oriente'),
  E('US', 'en', 'USD', 1, 'United States', 'Cicero Avenue|Flatbush Avenue|Ventura Boulevard|Canal Street|Beale Street|South Street|Haight Street|Bourbon Street|Peachtree Street|Music Row|Ocean Drive|Lombard Street|Newbury Street|Las Vegas Strip|Michigan Avenue|Sunset Boulevard|Mulholland Drive|Wall Street|Rodeo Drive|Madison Avenue|Fifth Avenue|Times Square', 'Union Station|Penn Station|South Station|Grand Central'),
  E('GB', 'en', 'GBP', 1, 'United Kingdom', 'Walworth Road|Kingsland Road|Cowley Road|Brick Lane|Deansgate|Bold Street|Park Street|Briggate|Broad Street|Grey Street|Buchanan Street|Portobello Road|Carnaby Street|Abbey Road|Baker Street|Royal Mile|King’s Road|Princes Street|Sloane Street|Savile Row|Knightsbridge|Covent Garden', 'Euston|Paddington|Victoria|Waterloo'),
  E('ES', 'es', 'EUR', 1, 'España', 'Avenida de la Albufera|Calle de Embajadores|Calle Bravo Murillo|Carrer de Sants|Calle Feria|Carrer de Blai|Calle Betis|Calle Laurel|Calle Sierpes|Carrer de la Pau|Calle Larios|Calle Fuencarral|La Rambla|Gran Vía de Bilbao|Calle de Alcalá|Avenida Diagonal|Paseo de la Concha|Rambla de Catalunya|Ortega y Gasset|Passeig de Gràcia|Calle de Serrano|Gran Vía', 'Chamartín|Santa Justa|Sants|Atocha'),
  E('FR', 'fr', 'EUR', 1, 'France', 'Rue d’Aubervilliers|Rue de la Goutte d’Or|Cours Julien|Rue de Lappe|Rue Oberkampf|Rue du Taur|Rue Mouffetard|Rue Sainte-Catherine|Rue Crébillon|Rue Mercière|Rue des Martyrs|La Canebière|Rue de la République|Rue de Rivoli|Quai des Chartrons|Rue de Rennes|Place Bellecour|Promenade des Anglais|La Croisette|Boulevard Saint-Germain|Avenue Montaigne|Place Vendôme', 'Saint-Charles|Part-Dieu|Austerlitz|Gare de l’Est'),
  E('DE', 'de', 'EUR', 1, 'Deutschland', 'Karl-Marx-Straße|Sonnenallee|Eisenbahnstraße|Venloer Straße|Schanzenstraße|Lange Straße|Oranienstraße|Sendlinger Straße|Sögestraße|Georgstraße|Prager Straße|Schildergasse|Königstraße|Zeil|Reeperbahn|Friedrichstraße|Leopoldstraße|Jungfernstieg|Neuer Wall|Königsallee|Maximilianstraße|Kurfürstendamm', 'Köln Hbf|Hamburg Hbf|München Hbf|Berlin Hbf'),
  E('CH', 'de', 'CHF', 1, 'Schweiz · Suisse', 'Langstrasse|Rue de Berne|Klybeckstrasse|Badenerstrasse|Rue de Lausanne|Lorrainestrasse|Steinenvorstadt|Rue de Carouge|Pilatusstrasse|Niederdorfstrasse|Rue de Bourg|Marktgasse|Freie Strasse|Kramgasse|Grand-Rue|Limmatquai|Via Nassa|Bellevue|Quai du Mont-Blanc|Via Serlas|Rue du Rhône|Bahnhofstrasse', 'Basel SBB|Bern|Genève-Cornavin|Zürich HB'),
  E('IT', 'it', 'EUR', 1, 'Italia', 'Via Prenestina|Via Padova|Via Pré|Via del Pigneto|Via Paolo Sarpi|Via Maqueda|Via Zamboni|Spaccanapoli|Via Etnea|Via Garibaldi|Via Toledo|Via Po|Via dell’Indipendenza|Corso Buenos Aires|Via Mazzini|Via dei Calzaiuoli|Corso Vittorio Emanuele|Via Veneto|Via del Corso|Via Tornabuoni|Via Condotti|Via Montenapoleone', 'Santa Maria Novella|Napoli Centrale|Milano Centrale|Roma Termini'),
  E('BR', 'pt', 'BRL', 5, 'Brasil', 'Avenida Celso Garcia|Rua 25 de Março|Avenida São João|Rua da Carioca|Rua do Lavradio|Ladeira do Pelourinho|Rua da Bahia|Rua Augusta|Rua Treze de Maio|Rua da Praia|Rua do Bom Jesus|Rua XV de Novembro|Avenida Sete de Setembro|Avenida Afonso Pena|Rua dos Pinheiros|Avenida Boa Viagem|Rua Padre Chagas|Avenida Atlântica|Rua Oscar Freire|Avenida Vieira Souto|Avenida Faria Lima|Avenida Paulista', 'Júlio Prestes|Estação da Sé|Central do Brasil|Estação da Luz'),
  E('TR', 'tr', 'TRY', 50, 'Türkiye', 'Vatan Caddesi|Tarlabaşı Bulvarı|Yeniçeriler Caddesi|Sakarya Caddesi|Cumhuriyet Caddesi|Atatürk Bulvarı|Kıbrıs Şehitleri|Tunalı Hilmi Caddesi|Galip Dede Caddesi|Konyaaltı Caddesi|Kızılay Meydanı|Halaskargazi Caddesi|Bahariye Caddesi|Kordon Boyu|Divanyolu Caddesi|Büyükdere Caddesi|Moda Caddesi|Bağdat Caddesi|Bebek Sahili|Abdi İpekçi Caddesi|Taksim Meydanı|İstiklal Caddesi', 'Basmane|Ankara Garı|Sirkeci|Haydarpaşa'),
].map((p) => [p.code, p]));

const TZ = {
  PT: 'Europe/Lisbon Atlantic/Azores Atlantic/Madeira', GB: 'Europe/London Europe/Belfast Europe/Dublin', ES: 'Europe/Madrid Atlantic/Canary Africa/Ceuta',
  FR: 'Europe/Paris Europe/Monaco Europe/Brussels Europe/Luxembourg', DE: 'Europe/Berlin Europe/Busingen Europe/Vienna', CH: 'Europe/Zurich Europe/Vaduz', IT: 'Europe/Rome Europe/San_Marino Europe/Vatican',
  TR: 'Europe/Istanbul Asia/Istanbul', BR: 'America/Sao_Paulo America/Bahia America/Fortaleza America/Recife America/Manaus America/Belem America/Cuiaba America/Campo_Grande America/Maceio America/Araguaina America/Porto_Velho America/Rio_Branco America/Boa_Vista America/Noronha America/Santarem',
};
// Country from the device clock's time zone: no GPS, no IP lookup.
export function guessCountry() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    for (const [c, l] of Object.entries(TZ)) if (l.split(' ').includes(tz)) return c;
  } catch { /* fall through */ }
  const region = (navigator.language || '').split('-')[1]?.toUpperCase();
  if (PACKS[region]) return region;
  return { pt: 'PT', es: 'ES', fr: 'FR', de: 'DE', it: 'IT', tr: 'TR' }[(navigator.language || '').slice(0, 2)] ?? 'US';
}
