# Soffloppet – steg 2: informationsarkitektur och sidkomponenter

Granskning: 18 november 2026\. Status: första strukturerade genomgång klar, med begränsningar.

# Syfte och metod

Jämföra vilka funktionella sektioner och navigationsmönster som används på etablerade tävlingswebbplatser. Webbplatserna har öppnats och deras läsbara HTML-innehåll, rubriker, länkar och menystruktur har granskats. Detta är INTE en verifierad visuell granskning av desktop/mobil, CSS, färger eller faktisk skärmbild. Förekomst betyder att elementet kunde observeras i sidinnehåll; frånvaro i textutdrag betyder inte att elementet saknas på webbplatsen. De tillgängliga utdragen kan vara cachelagrade och representera olika publiceringstidpunkter.

# Underlag och täckning

18 av de 22 ursprungliga referenserna kunde läsas i denna omgång: Göteborgsvarvet, Stockholm Marathon, Lidingöloppet, Vasaloppet, Midnattsloppet, Vårruset, Tjejmilen, Vätternrundan, Copenhagen Marathon, Royal Run, Oslo Maraton, Helsinki City Run, Reykjavik Marathon, Berlin Marathon, London Marathon, Amsterdam Marathon, Great North Run, Valencia Marathon. Blodomloppet gav timeout. Vansbrosimningen, En Svensk Klassiker och Paris Marathon har inte ingått i denna omgångs komponentgranskning. Totalt 18 läsbara av 22\.

# Observerade mönster

1\. Primär anmälan/registrering. Tydliga anmälningslänkar förekommer hos bland andra Vasaloppet, Stockholm Marathon, Vårruset, Vätternrundan, Oslo Maraton, Helsinki City Run, Berlin Marathon och Amsterdam Marathon. Göteborgsvarvet visar i stället kölista när loppet är slutsålt. Detta talar för en tillståndsberoende huvudknapp (anmälan / kölista / stängd) snarare än statisk text.  
2\. Evenemangets identitet, datum och utmaning. Göteborgsvarvet anger datum och 21 km; Vasaloppet har en tydlig frågerubrik och sportval; Copenhagen Marathon anger tävlingsdag och starttid; Valencia visar datum i sidhuvudet. Värdet för besökaren är snabb orientering om vilket evenemang sidan gäller.  
3\. Flera lopp på samma webbplats. Vasaloppet har skidor/cykel/löpning, Midnattsloppet olika städer och digitalt lopp, Vårruset ortsval, Vätternrundan flera distanser, Tjejmilen flera evenemang och Great Run en evenemangsfamilj. Detta är särskilt relevant för Soffloppets planerade återkommande deltävlingar.  
4\. Deltagarservice i navigationen. Exempel: Göteborgsvarvet har deltagarinformation, bana, frågor och svar och min anmälan; Berlin Marathon har förberedelser, race day, bana och resultat; Oslo Maraton har deltagarinformation, distanser och min sida. Informationen ligger ofta under egna huvud- eller undermenyer.  
5\. Resultat/startlistor som separata ingångar. Stockholm Marathon har startlista och resultatarkiv, Göteborgsvarvet resultat, Midnattsloppet startlista/resultat, Vätternrundan resultat/startlistor, Reykjavik resultat, Great Run resultat. Copenhagen Marathon har en särskild entry list. Dessa är inte nödvändigtvis funktioner på startsidan utan länkar vidare.  
6\. Nyheter och inspirationsinnehåll. Göteborgsvarvet, Vasaloppet, Copenhagen Marathon och Berlin Marathon visar nyheter, träning eller redaktionellt innehåll. För Soffloppet är detta ett möjligt senare steg, inte ett självklart MVP-krav.  
7\. Sponsorer och partners. Göteborgsvarvet har omfattande partnernavigation, Oslo Maraton sponsorlogotyper och Berlin Marathon särskild sponsorsektion. Sponsring fungerar som en del av evenemangets institutionella inramning. Det är en designobservation, inte en rekommendation att skapa vilseledande sponsorskap.  
8\. Konton och externa anmälningssystem. Stockholm Marathon länkar till Marathongruppens anmälnings- och hanteringsdomäner, Copenhagen Marathon och Oslo Maraton till Onreg, Vätternrundan till My Pages. Slutsats: marknadsföringssidan och transaktionsflödet kan vara tekniskt separata. Soffloppet behöver dock inte efterlikna den komplexiteten.

# Jämförelsematris – verifierade exempel, inte totalfrekvenser

Element \| Göteborgsvarvet \| Vasaloppet \| Midnattsloppet \| Vårruset \| Copenhagen Marathon \| Berlin Marathon  
Anmälan/huvudåtgärd \| Kölista (slutsålt) \| Till anmälan \| Registration \| Till din stad \| Log in/partners \| Registration information  
Flera lopp \| Ja \| Ja, flera sporter \| Ja, städer/digitalt \| Ja, orter \| Ett huvudlopp \| Flera klasser/format  
Resultat/startlista \| Ja \| Ej verifierat i detta utdrag \| Ja \| Ej verifierat i detta utdrag \| Entry list \| Results  
Deltagarinfo/FAQ \| Ja \| Ej verifierat i detta utdrag \| FAQ \| FAQ \| FAQ \| Event FAQ  
Nyheter/inspiration \| Ja \| Ja \| Ej verifierat i detta utdrag \| Ej verifierat i detta utdrag \| News \| News/media  
Partners/sponsorer \| Ja \| Sponsornyheter \| Partners \| Ej verifierat i detta utdrag \| Partners \| Sponsors & partners

# Observationer per webbplats och käll-URL

01 Göteborgsvarvet https\://www\.goteborgsvarvet.se/ — omfattande navigation; datum, kölista, nyheter, resultat och partners.  
02 Stockholm Marathon https\://stockholmmarathon.se/ — anmälan, startlista, resultatarkiv, inspiration och mina sidor.  
03 Lidingöloppet https\://www\.lidingoloppet.se/ — hero, kommande lopp och kommande evenemang.  
04 Vasaloppet https\://vasaloppet.se/ — sportval, tydlig anmälan, nyheter och mina sidor.  
05 Midnattsloppet https\://midnattsloppet.com/ — ortsvisa loppkort, distanser, digitalt lopp, FAQ och resultat.  
06 Vårruset https\://varruset.se/ — ortsval, distanser, deltagarförmåner och FAQ.  
07 Tjejmilen https\://tjejmilen.se/ — flera lopp, resultatarkiv och min sida.  
08 Vätternrundan https\://www\.vatternrundan.se/en — loppkatalog, registrering, FAQ, resultat och mina sidor.  
09 Copenhagen Marathon https\://copenhagenmarathon.dk/en/ — datum/starttid, entry list, nyheter och partnerinformation.  
10 Royal Run https\://royalrun.dk/ — värdstäder, resultat, träning och gemenskapsinnehåll.  
11 Oslo Maraton https\://oslomaraton.no/ — tydlig anmälan, distanser, bana, deltagarinfo och sponsorer.  
12 Helsinki City Run https\://helsinkicityrun.fi/en/ — gemensam evenemangssida för många distanser, registrering.  
13 Reykjavik Marathon https\://www\.rmi.is/en — registrering, resultat, nedräkning, distanser och välgörenhet.  
14 Berlin Marathon https\://www\.bmw-berlin-marathon.com/en/ — djup navigation grupperad i registration, preparation, race day och media.  
15 London Marathon https\://www\.londonmarathonevents.co.uk/london-marathon — koncern/evenemangsnavigation, deltagarinformation och resultat.  
16 Amsterdam Marathon https\://www\.tcsamsterdammarathon.eu/ — registrering, slutsålt-status, vidareförsäljning och program.  
17 Great North Run https\://www\.greatrun.org/events/great-north-run/ — evenemangsfamilj, träning, resultat, bilder och FAQ.  
18 Valencia Marathon https\://www\.valenciaciudaddelrunning.com/en/marathon/maraton/ — djup navigation för registrering, regler, bana och deltagarservice.

# Ej granskade i steg 2

Blodomloppet https\://blodomloppet.se/ — timeout. Vansbrosimningen https\://vansbrosimningen.se/ och En Svensk Klassiker https\://ensvenskklassiker.se/ — ej öppnade i denna genomgång. Paris Marathon https\://www\.schneiderelectricparismarathon.com/en/ — ej öppnad i denna genomgång. Ingen komponentförekomst ska tillskrivas dessa fyra utan ny granskning.

# Preliminära slutsatser för Soffloppet – tolkningar, inte observationer

A. Visa loppets namn, datum och tydlig anmälan direkt på startsidan.  
B. Presentera årscykelns lopp som separata kort eller sektioner; låt besökaren välja aktuell deltävling.  
C. Ge tävlingsklasser och stilar (klassisk pinnsoffa/frisstil) en egen lättfunnen informationssektion.  
D. Håll navigationen liten i MVP: Loppen, Regler, Anmälan, Frågor & svar. Startbevis/PDF visas efter anmälan.  
E. Bygg inte publik resultatdatabas eller kontosystem enbart för att andra tävlingar har det.  
F. Den seriösa formen kan byggas av rubrikhierarki, formell evenemangsinformation och tydliga funktioner; humor läggs i texterna.

# Begränsningar och nästa steg

Denna analys verifierar inte visuell placering av knappar, färger, typsnitt, mobilmenyer eller grafiska detaljer. Sådana påståenden kräver faktisk skärmbildsgranskning. Nästa steg är steg 3: visuell identitet, med separat evidens för observerade visuella detaljer.  
