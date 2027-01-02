# Changelog

## [0.28.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.27.0...meteojoy-app-v0.28.0) (2027-01-02)


### Features

* **web:** scientific mode compares two models for the chosen day ([0f0be48](https://github.com/meteojoy/app/commit/0f0be487ced5ffad88202288fc74dffa1e8e8772))
* **web:** weather layers on the map instead of the index ([3a90306](https://github.com/meteojoy/app/commit/3a903065bd25cb4ffd4dd2e376c15a42afaf98c8))

## [0.27.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.26.0...meteojoy-app-v0.27.0) (2027-01-02)


### Features

* **web:** the details tell apart the other forecasts from the factors on the median days ([6fac726](https://github.com/meteojoy/app/commit/6fac726ffaaa4af3234f03c7e0c5a95f54c191dc))


### Performance Improvements

* **web:** the chart of the past year loads only the chosen activity ([f70ffe5](https://github.com/meteojoy/app/commit/f70ffe5a0c2c13e8efa1ae66d81b8c97e895a6f3))

## [0.26.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.25.0...meteojoy-app-v0.26.0) (2027-01-02)


### Features

* **web:** an article about rain and wind on mountains ([7db6cac](https://github.com/meteojoy/app/commit/7db6cac14fc85bc63f4e32d8aab4d9d66c9af9a8))


### Bug Fixes

* **infra:** a deploy waits for an image the registry does not serve yet ([854f503](https://github.com/meteojoy/app/commit/854f5036f6b0072ff618d8b431b4b08a175361f9))
* **web:** no best start is named on a day with an index of 0 ([d694c32](https://github.com/meteojoy/app/commit/d694c3267d5651dfe4843f7f583fddf021ec66c0))
* **web:** the details of a peak show the numbers of the summit ([a324087](https://github.com/meteojoy/app/commit/a3240878109e71510725bb2de78996826c74849d))
* **web:** the source list names the terrain and forest data of the peaks ([dea66fd](https://github.com/meteojoy/app/commit/dea66fd448c5f4d36dbb2aea16ff39a1ea00f86e))

## [0.25.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.24.0...meteojoy-app-v0.25.0) (2026-12-31)


### Features

* **web:** the privacy notice covers Premium received as a gift ([ec3750d](https://github.com/meteojoy/app/commit/ec3750df1f2e5f52d7328cf85405a36652954bb5))

## [0.24.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.23.0...meteojoy-app-v0.24.0) (2026-12-31)


### Features

* **web:** the best day of every activity at a point, in one table ([55682b9](https://github.com/meteojoy/app/commit/55682b9491b88400654a45269d95cc0bc1eac3c1))
* **web:** the favourite places cover days 6 to 15 with Premium ([0764d24](https://github.com/meteojoy/app/commit/0764d24612563a41e63836481308e5a4e60bd9cd))


### Bug Fixes

* **api:** the sign-in says so when the email with the code cannot be sent ([b537f31](https://github.com/meteojoy/app/commit/b537f31eced68b5f0cb76e57e6e07c85a3a4835d))
* **ci:** the deploy checks the identity of the server ([2cc1c23](https://github.com/meteojoy/app/commit/2cc1c23428c1cee1802fb033e1d6a80a237a0795))
* **infra:** a changed Caddyfile takes effect with the production deploy ([c583022](https://github.com/meteojoy/app/commit/c5830221288102283f64c0c3e2a615767673f8bc))
* **infra:** a failed restore never leaves the API stopped ([c688d9b](https://github.com/meteojoy/app/commit/c688d9b94f4da91d08c3c6879e6265f8d5b41171))
* **web:** a saved observation is not reported as failed ([95b49b1](https://github.com/meteojoy/app/commit/95b49b1ff7f168846d1685a27d4c46c9545c0242))
* **web:** lost connections and new runs no longer break the page ([a861bbe](https://github.com/meteojoy/app/commit/a861bbe29f075da2838ec96e65266d23c7b741c6))
* **web:** the sky of a day counts every hour of a sparse step for thunder ([19506aa](https://github.com/meteojoy/app/commit/19506aaab5c811099f12cfdfaac035b243d05631))

## [0.23.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.22.0...meteojoy-app-v0.23.0) (2026-12-31)


### Features

* days 6 to 15 open with Premium through signed file addresses ([fd6f01c](https://github.com/meteojoy/app/commit/fd6f01c00cd68a4830652d685735cd91c3aa00b8))

## [0.22.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.21.1...meteojoy-app-v0.22.0) (2026-12-31)


### Features

* **web:** the highest UV index of the day at a point ([ec8918a](https://github.com/meteojoy/app/commit/ec8918ab6d580bc3a1e62a8654c8320b0e94240d))
* **web:** the predictability of the forecast as a map layer ([38fd58b](https://github.com/meteojoy/app/commit/38fd58bd00fa5de7b009be4a637bc07943badb8c))
* **web:** the title and the description name cycling and the beach too ([56a9489](https://github.com/meteojoy/app/commit/56a9489a03655a0ac8047049bfec3d638097a148))


### Bug Fixes

* **web:** no best time of the day where every hour is worth nothing ([0e51779](https://github.com/meteojoy/app/commit/0e517793f848d39d2ab09cc1f84b40f1c71e423f))
* **web:** the stripes of thunder are slanted again ([c53407c](https://github.com/meteojoy/app/commit/c53407cdbed0defdc2368002510d82a2a8bc6ad2))

## [0.21.1](https://github.com/meteojoy/app/compare/meteojoy-app-v0.21.0...meteojoy-app-v0.21.1) (2026-12-31)


### Bug Fixes

* **infra:** deploys refresh Postgres and Caddy and drop images older than three days ([6217b2c](https://github.com/meteojoy/app/commit/6217b2c8cae2a824e1c86abee3a8be9c4db3e6ea))
* **web:** the sheet of a peak no longer covers the point on phones, tidier legend ([07c2730](https://github.com/meteojoy/app/commit/07c273082f9028ca8930adfe8cac3ce99085e88e))

## [0.21.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.20.0...meteojoy-app-v0.21.0) (2026-12-31)


### Features

* **web:** a separate danger of the activity shows as blue stripes ([85189ba](https://github.com/meteojoy/app/commit/85189baf08c6471013cdca148b96207e5ced8994))
* **web:** the panel can name wind, water temperature and a wet road ([d956845](https://github.com/meteojoy/app/commit/d956845424ad40dec32e65c74f60ea8330918c31))
* **web:** the place of an observation can be searched, its times are on the 24-hour clock ([06278ee](https://github.com/meteojoy/app/commit/06278ee484a31fed3eaf5c36eb9404ce6d854479))
* **web:** the series of a point come from one pack per activity ([d6df49f](https://github.com/meteojoy/app/commit/d6df49f94675de474eb3ae4df25181d11bc0172e))


### Bug Fixes

* **web:** phones held sideways get the mobile layout, the details no longer cover the legend ([40f2c1f](https://github.com/meteojoy/app/commit/40f2c1fa720e44c76f46015ec828a97337d2fbfc))

## [0.20.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.19.0...meteojoy-app-v0.20.0) (2026-12-30)


### Features

* observations are rated on the gauge of the logo, clouds are picked by icon ([19094f2](https://github.com/meteojoy/app/commit/19094f2e0bc8cd15ef7e795b59574f08c3f90f00))
* **web:** the ten best destinations by plane instead of three ([ce144c3](https://github.com/meteojoy/app/commit/ce144c3540b00a24caa2d5828243f84c3045dff4))


### Bug Fixes

* **web:** a point loads even if a download fails at first ([90b7f3e](https://github.com/meteojoy/app/commit/90b7f3ea65d1043ae66ced684a57763396b76ffd))

## [0.19.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.18.0...meteojoy-app-v0.19.0) (2026-12-29)


### Features

* **api:** the search finds places by their alternative names ([d0e5a84](https://github.com/meteojoy/app/commit/d0e5a84f6f5095790bd19404a2f6227f43e33fd9))
* **web:** solar radiation in the scientific meteogram ([2e47996](https://github.com/meteojoy/app/commit/2e47996aaa864de831bb632b3beb20600b54111a))
* **web:** the bubble shows the sky with an icon, the kinds of cloud and the temperature ([a42a72f](https://github.com/meteojoy/app/commit/a42a72f16f9e70803754b94efae99c56ade5ce2c))

## [0.18.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.17.0...meteojoy-app-v0.18.0) (2026-12-29)


### Features

* **web:** favourite places, ranked by the index of the day ([a6cb350](https://github.com/meteojoy/app/commit/a6cb35091ebc41be75c6a2d83868354a50e9cb4b))

## [0.17.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.16.0...meteojoy-app-v0.17.0) (2026-12-29)


### Features

* **api:** a place on the border names every country ([cbd0bfe](https://github.com/meteojoy/app/commit/cbd0bfe67652ae882d610f7186e61f2480181b8b))
* **web:** an article on foehn and bora, out at the launch ([1a48413](https://github.com/meteojoy/app/commit/1a484135b7cb2ed701ae14297f580799223f5a5b))
* **web:** the nearby ranking covers the mountain ranges of Europe ([ab75814](https://github.com/meteojoy/app/commit/ab75814bf5f60230343d4497f69fc0646ffe6671))
* **web:** the privacy notice covers the Facebook page ([614e151](https://github.com/meteojoy/app/commit/614e151a4b1553d2c28b12506249b459f0f269a6))

## [0.16.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.15.0...meteojoy-app-v0.16.0) (2026-12-29)


### Features

* **contracts:** a layer for how the daily index has changed since yesterday ([55ac74a](https://github.com/meteojoy/app/commit/55ac74a2201ff0564c55e1e4b72194fbcd42abc2))
* **contracts:** extremes of the forecast by country ([6cc7ae4](https://github.com/meteojoy/app/commit/6cc7ae47ab218d0adb0f20f59f284ae5707cfb6f))
* **contracts:** the point pack may hold the daily index of earlier runs ([2acf40d](https://github.com/meteojoy/app/commit/2acf40d11ac94c53cf015d079238073f3b3fe602))
* **web:** a calendar to subscribe to for every mountain range ([15bde8f](https://github.com/meteojoy/app/commit/15bde8fa76fba59733373bac2f86d12cac936d19))
* **web:** a knowledge base on inversions and freezing rain, out at the launch ([49654ce](https://github.com/meteojoy/app/commit/49654cefd8af88070731684902d7179636a9cd32))
* **web:** a map layer shows where the forecast has changed since yesterday ([780e5b5](https://github.com/meteojoy/app/commit/780e5b5d93a29d060d4020a9e9128832d8ff3705))
* **web:** extremes by country, and the header buttons in a menu ([72056a1](https://github.com/meteojoy/app/commit/72056a1df766d8114392672d2ae5af0b96c05ad3))
* **web:** the details chart how the forecast of the day has changed in five days ([4d18219](https://github.com/meteojoy/app/commit/4d182193a207b28907ea003f89ed72b0a937d0d2))
* **web:** the details say in a sentence what holds the index back and when ([305a9e1](https://github.com/meteojoy/app/commit/305a9e1257e0a3af122baadbac4dcce516b4a705))


### Bug Fixes

* **api:** a failed query no longer writes its parameters to the log ([2bd776c](https://github.com/meteojoy/app/commit/2bd776c75cd6b30bbc266665c4f3b766425a689a))
* **infra:** caddy error logs leave out the visitor's address and the search text ([4949002](https://github.com/meteojoy/app/commit/494900267b62a086030e3939e7b92bfc68a10099))
* **web:** the method page says that the model often misses freezing rain ([bd08094](https://github.com/meteojoy/app/commit/bd0809473c6be86873a39cc63913d582e48c1490))

## [0.15.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.14.0...meteojoy-app-v0.15.0) (2026-12-29)


### Features

* **web:** scientific mode shows the convective energy and the chance of thunder ([5f96f35](https://github.com/meteojoy/app/commit/5f96f35838a7b93448a5bbda7f8ac0f2e7d34a7c))


### Bug Fixes

* **api:** the email code endpoints exist only with an email provider ([2ac9e65](https://github.com/meteojoy/app/commit/2ac9e6546f6e8226dc89501dcbcd8acecacb56ab))
* **infra:** caddy gets only the two domain names, not the whole .env ([61e810f](https://github.com/meteojoy/app/commit/61e810fc4ddc1a2b0ce4efd9ea9e2b5856e1098a))
* **web:** the last free day keeps its layer next to the premium days ([f3637ac](https://github.com/meteojoy/app/commit/f3637acb6bf2033a563ad2d50731e1b41275d55d))
* **web:** the slider handle returns to the middle of the day after every click ([0477317](https://github.com/meteojoy/app/commit/0477317607156ee7240ce054b48bd0798937da13))

## [0.14.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.13.0...meteojoy-app-v0.14.0) (2026-12-28)


### Features

* **api:** a point on a summit is named after the summit ([512ba9e](https://github.com/meteojoy/app/commit/512ba9e80d33d294b2eb5c6a90c50bed51988ffd))
* **contracts:** good and excellent days per month for a mountain range ([975d4d8](https://github.com/meteojoy/app/commit/975d4d834710a0696ec355aca7fd18f9fd106072))
* **contracts:** optional daily weather and a chosen summit per mountain range ([c423c17](https://github.com/meteojoy/app/commit/c423c1767b88d1d54bbc07df841a4bb98c274d8e))
* **infra:** restore script that keeps the current database, tested with the real backup ([c1bda25](https://github.com/meteojoy/app/commit/c1bda25b53b285d4c889f763c5e06548442e551f))
* **web:** a page on how the index is made and how accurate it is ([f3cef67](https://github.com/meteojoy/app/commit/f3cef67312153d3b9be00d3db7bbc02eff4bf056))
* **web:** a picture of the hiking days that other websites can embed ([e4b08f8](https://github.com/meteojoy/app/commit/e4b08f86515ac3c3d5d172435fa6880f09dda372))
* **web:** installable app that opens offline at the last view ([55546c8](https://github.com/meteojoy/app/commit/55546c872b054e5e3f05e471a6de5838dde380e0))
* **web:** language switch in the header ([05f5b60](https://github.com/meteojoy/app/commit/05f5b609f0de6ed127ad5c9f79b086409d914a45))
* **web:** map labels in the language of the page ([1f41cc2](https://github.com/meteojoy/app/commit/1f41cc2ee6e6ea05ace1e221409fc674d0a8dd72))
* **web:** mark the data as not certified next to its sources ([4b3d9e5](https://github.com/meteojoy/app/commit/4b3d9e5b9a5c3a65b30c094d8a1c32af2ff15dfb))
* **web:** page title and description per language, robots.txt and a real 404 ([04ad1e8](https://github.com/meteojoy/app/commit/04ad1e8d8faea282e75df687b07be58671d27a61))
* **web:** preview card for shared links ([9e4a42d](https://github.com/meteojoy/app/commit/9e4a42df694b5b5ea1166054fb1d86642294e696))
* **web:** readable weather pages for every mountain range, with a sitemap ([493c532](https://github.com/meteojoy/app/commit/493c53224f3824d73324edf850a2bb27c51c5470))
* **web:** scientific mode with the index split into points per factor ([2495251](https://github.com/meteojoy/app/commit/2495251c6def363ab79fdf9f4ab03c9e217c5366))
* **web:** share the weather of a point as an image card ([255e1dd](https://github.com/meteojoy/app/commit/255e1dd7ecb0ef1e975580f0e7801aeb2b3f2409))
* **web:** shared links show the place and the day in the sender's language ([df4bf2f](https://github.com/meteojoy/app/commit/df4bf2f97f22cd4b243ae33d5d7c2a42834e99ac))
* **web:** the bubble of a peak rates the summit itself ([a15070b](https://github.com/meteojoy/app/commit/a15070b0021bbe9954e41f759ba5bcc017ff0b41))
* **web:** the share card of a peak rates the summit itself ([225d926](https://github.com/meteojoy/app/commit/225d9263c5d76467b53d3a16d5d3384a52754ac3))
* **web:** when is the best time to hike, month by month ([b4bb12c](https://github.com/meteojoy/app/commit/b4bb12cc235ed0791707d69bbc1e2468a2fd2671))


### Bug Fixes

* **web:** clearer English texts ([56b2021](https://github.com/meteojoy/app/commit/56b20215891007f4f77c77773c32814fbcbdbfa9))
* **web:** earlier connections to the data, metres in lower case ([a1b9f28](https://github.com/meteojoy/app/commit/a1b9f28dd85e52f463ea9b5e293eea23e5349dd8))
* **web:** keep the shared view when a panel opens before the map has loaded ([92bddec](https://github.com/meteojoy/app/commit/92bddec76ca0077e9c9347ac9119189d2b27031a))
* **web:** the installed app opens offline right after the first visit ([caf3955](https://github.com/meteojoy/app/commit/caf3955d6d297ed10674ec9c2e2286da1676f164))
* **web:** the texts of the embedded picture fit with wide system fonts ([060c869](https://github.com/meteojoy/app/commit/060c8697c0471af571707ee4c3214f7e55d78844))


### Performance Improvements

* **api:** common search prefixes skip the typo matching, load test added ([afaadba](https://github.com/meteojoy/app/commit/afaadba465075352fc995bbaa2d225ffec06f908))

## [0.13.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.12.0...meteojoy-app-v0.13.0) (2026-12-28)


### Features

* **contracts:** daily index of the mountain ranges ([8b86cb0](https://github.com/meteojoy/app/commit/8b86cb051eed21ae10448d40f9b87b17298db711))
* **contracts:** the index of the past year ([98d4d6f](https://github.com/meteojoy/app/commit/98d4d6f6877984ad65377a3d62a923953cf9dcab))
* **infra:** daily database backup to R2 ([839b939](https://github.com/meteojoy/app/commit/839b93960c172cb156123e914b032139af102642))
* **web:** best start of the day for the chosen length ([31e6219](https://github.com/meteojoy/app/commit/31e621925640c064997741d6521f2026410b2ea7))
* **web:** nearby mountain ranges ranked by the day's index ([97baaf3](https://github.com/meteojoy/app/commit/97baaf37009e96d6511efefff277ba50c9938730))
* **web:** show the day under the cursor on the chart of the past year ([81de4bb](https://github.com/meteojoy/app/commit/81de4bbbaf1d29f26bc8250b195705e8b482b7b1))
* **web:** sunshine hours as a map layer ([7eea27b](https://github.com/meteojoy/app/commit/7eea27bfef52d4e2bab30fd835d169bd3f0d809b))
* **web:** the past year of a point as a chart in the details ([824d195](https://github.com/meteojoy/app/commit/824d1952176ec85062477cd3cb48e5d5840ba3c8))


### Bug Fixes

* **web:** keep the layer list on the screen on phones ([3e17d20](https://github.com/meteojoy/app/commit/3e17d20f9069b4a16b1634dee1a3f023e715ab8c))
* **web:** offer trips from tomorrow on, not for today ([06a65ae](https://github.com/meteojoy/app/commit/06a65aef1b3eecaee2a10cbffea6582ce553904c))

## [0.12.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.11.0...meteojoy-app-v0.12.0) (2026-12-27)


### Features

* **web:** crosshair over the map, hand over a selectable peak ([44e6f83](https://github.com/meteojoy/app/commit/44e6f83ef4bee20e5dc2bf2f02632bd3529404fb))


### Bug Fixes

* **web:** keep the details panel free of sideways scrolling, one card per chart ([5f07f10](https://github.com/meteojoy/app/commit/5f07f108b9d335159960d9a3cea15c7c8a01a401))
* **web:** show every time in 24-hour format and keep the slider bubble whole ([607801a](https://github.com/meteojoy/app/commit/607801ae0678fa5d8fcd989e50f9af56483346dd))

## [0.11.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.10.0...meteojoy-app-v0.11.0) (2026-12-27)


### Features

* accounts and weather observations ([47cd24b](https://github.com/meteojoy/app/commit/47cd24ba21afe7f199fc3b0d5dd378b2d85c8cb5))
* **api:** keep sign-ins for half a year and purge expired rows daily ([4812446](https://github.com/meteojoy/app/commit/4812446fe553fe991132f1b2653f5d054cfca982))
* detailed 2 km forecast layer for the Alps ([ffb7f07](https://github.com/meteojoy/app/commit/ffb7f0791fbb2d764513c8335daaa56e52992c7d))
* **web:** chance of thunder as red stripes over the index ([67dc92c](https://github.com/meteojoy/app/commit/67dc92c882145ca1cb29aa3ff6a80046866d259d))
* **web:** expected hours of sunshine in the sun row of a point ([dbd5b0c](https://github.com/meteojoy/app/commit/dbd5b0c16313febdef18ff5b93d09c6b99a6cd05))
* **web:** leave out the cloud base row when the run gives no cloud data ([8f9e164](https://github.com/meteojoy/app/commit/8f9e1647bbbb0567fd6a5c2da7165b920d19a643))
* **web:** link the terms and the privacy notice from the sign-in form ([c411460](https://github.com/meteojoy/app/commit/c41146063af6ece4a8b2c9a3b66749c28457d98b))
* **web:** privacy notice in English and Hungarian ([c875401](https://github.com/meteojoy/app/commit/c875401a6aa1330dcd8bfe01fbd1dbc94de6b5a1))
* **web:** short source line on the map, full list with licences in the terms panel ([9b7274c](https://github.com/meteojoy/app/commit/9b7274c73f379901aebbda80d616e83c982129a7))
* **web:** terms of use in English and Hungarian ([2239e2d](https://github.com/meteojoy/app/commit/2239e2d380504ab8281150dc7c23da27a21e382c))


### Bug Fixes

* **web:** keep the click on a panel button while the map writes the URL ([5342eaa](https://github.com/meteojoy/app/commit/5342eaa66a5ce2865b777e7d34574508d2634a6c))
* **web:** keep the day strip colours while the series of a new place loads ([0fdc626](https://github.com/meteojoy/app/commit/0fdc626251691ed1eb2bc480b25da60548524203))

## [0.10.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.9.0...meteojoy-app-v0.10.0) (2026-12-27)


### Features

* **api:** name of the nearest settlement to a point ([43fb893](https://github.com/meteojoy/app/commit/43fb89382e51afd5fa9565b86d4715a14ce69a0c))
* **web:** own location, point names and a resizable details sheet ([aae8a10](https://github.com/meteojoy/app/commit/aae8a10e6e7be4957c87846c46f3f02423dc3afb))

## [0.9.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.8.0...meteojoy-app-v0.9.0) (2026-12-27)


### Features

* **api:** place search from the own database ([f6f8bf6](https://github.com/meteojoy/app/commit/f6f8bf6b9b569711da39a8de3e75822c1aa1b593))
* **infra:** accept only Cloudflare's origin pulls at the server ([2aa1bf9](https://github.com/meteojoy/app/commit/2aa1bf99a0f30211759aef074e311c2601af9964))
* **web:** search places through the own API ([311317d](https://github.com/meteojoy/app/commit/311317dad85a05dca0a6b64c00ad944589db2c44))


### Bug Fixes

* **ci:** deploy production from the release workflow ([ed84d51](https://github.com/meteojoy/app/commit/ed84d5120c371cfe99285350b294e493f0f150b7))
* **ci:** set up buildx so the deploy build can export its cache ([69db4cf](https://github.com/meteojoy/app/commit/69db4cf990dcf7efb3d577c60fc7a10c294c4c40))

## [0.8.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.7.0...meteojoy-app-v0.8.0) (2026-12-24)


### Features

* **contracts:** area predictability per day in the trip index ([1b22a10](https://github.com/meteojoy/app/commit/1b22a104481a440f4f70e1e279a7a0b775c9ca5a))
* **contracts:** ensemble band fields for the meteogram ([2539862](https://github.com/meteojoy/app/commit/2539862cd42e6b108a7656789796c4891c3eb4a5))
* **contracts:** peak forecast in z12 tiles of JSON peak series ([9f8dc85](https://github.com/meteojoy/app/commit/9f8dc85aa7799c6d63b688c6b73be4ae061a3f88))
* **contracts:** predictability point fields and the ensemble model ([d5cdfab](https://github.com/meteojoy/app/commit/d5cdfaba9f1870842023915afab82d0fb61edbe6))
* **web:** ensemble band behind the precipitation bars ([8276745](https://github.com/meteojoy/app/commit/82767456dab571df73ec2ce5fd9d4080bb81d0bd))
* **web:** ensemble plume on the meteogram ([987f7f9](https://github.com/meteojoy/app/commit/987f7f9f87dc3d9a9157123c362d4031624fc485))
* **web:** feels-like, gusts, cloud and snow share in the peak forecast ([b9029d0](https://github.com/meteojoy/app/commit/b9029d0620f67964a95e0b6fbe113e383debdeb2))
* **web:** forecast uncertainty as index opacity and an outlook in the popup ([e6e1241](https://github.com/meteojoy/app/commit/e6e12419f20ab8194f84f28a0ea88fc46614fd28))
* **web:** hiking index at the summit in the peak forecast ([25c8239](https://github.com/meteojoy/app/commit/25c8239a13a4680a424e3a7b3df3c4b57c39be5b))
* **web:** peak forecast in the point popup and a three-level table ([ec19af2](https://github.com/meteojoy/app/commit/ec19af26ffddc27d982c87015a74484ac8cc7cd3))
* **web:** predictability on the trip cards ([8aa1e00](https://github.com/meteojoy/app/commit/8aa1e001f623338e9b27e77970c16060173adf7b))
* **web:** tap an outlook day to jump the map to it ([eb4508d](https://github.com/meteojoy/app/commit/eb4508dffd215fd1ab74c94a67c1f35ac8c0577f))


### Bug Fixes

* **web:** keep the departure select inside the trip planner form ([d3b54cc](https://github.com/meteojoy/app/commit/d3b54cce370b92301a0f9ecd72880c9a99615d7b))

## [0.7.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.6.0...meteojoy-app-v0.7.0) (2026-12-23)


### Features

* **contracts:** a third airport tag by manual correction ([c91703a](https://github.com/meteojoy/app/commit/c91703ae9212188d34fdeb538481f54a955a8453))
* **contracts:** daily index per airport for the trip planner ([3dd874f](https://github.com/meteojoy/app/commit/3dd874f4b32cfa939dc0e98ff485e5cbd3c6bd12))
* **contracts:** days of the week on the routes from the main airports ([8038053](https://github.com/meteojoy/app/commit/8038053031136cc4a4f06e1e81e3783479949f0b))
* **contracts:** low-cost route network for the trip planner ([3762f5d](https://github.com/meteojoy/app/commit/3762f5d58fe67aa8170072ec566f55a51ca4674a))
* **trips:** activity tags on the destination airports ([86ac3af](https://github.com/meteojoy/app/commit/86ac3af0289b5ce0eba32ffac40e7331e84c4943))
* **trips:** tagged sample routes and a visible filter row ([14c2c65](https://github.com/meteojoy/app/commit/14c2c650ec6fc94a198ef6adfac589cf10e14210))
* **web:** trip planner panel over the map ([38e4184](https://github.com/meteojoy/app/commit/38e4184cd8e6abecbe024d42f87bcbaf572718ec))

## [0.6.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.5.0...meteojoy-app-v0.6.0) (2026-12-22)


### Features

* **web:** day length and golden hour at the point ([e4da2dd](https://github.com/meteojoy/app/commit/e4da2dd720d3b490d25ef9be02e2b5bc3e55f9f9))
* **web:** frosted glass surfaces over the map ([b5e7b08](https://github.com/meteojoy/app/commit/b5e7b08e49e7e384671c316963b0a49522a03a6c))
* **web:** run the map under a glass header ([29f0e5d](https://github.com/meteojoy/app/commit/29f0e5d774931cdf28a21adaf1687bab488483b6))
* **web:** stop the index at the real coastline ([5d85b2b](https://github.com/meteojoy/app/commit/5d85b2b217d5258ea6f88e8fd12d0a59ea55cc92))


### Bug Fixes

* **web:** keep basemap roads under the index in dark mode ([a0a854b](https://github.com/meteojoy/app/commit/a0a854be8271c39045d34f9a011d2096759811dd))
* **web:** keep the desktop popup clear of the toolbar ([672c61e](https://github.com/meteojoy/app/commit/672c61ea03d80f731a553e5995bb31f5cda95511))
* **web:** turn calendar days at local midnight ([db9844d](https://github.com/meteojoy/app/commit/db9844d477f4856f8d6bde6cb77b887696487967))

## [0.5.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.4.0...meteojoy-app-v0.5.0) (2026-12-21)


### Features

* best window end and night hours in the point popup ([fa90d8c](https://github.com/meteojoy/app/commit/fa90d8c6ab8a8adaa713f98a12003af4ca8af3c7))
* **web:** peaks layer from the basemap tiles ([9adb26b](https://github.com/meteojoy/app/commit/9adb26b1bdad4b792f7c71182159e5f1e941a8f3))
* **web:** sun path next to the legend ([218ded5](https://github.com/meteojoy/app/commit/218ded5ef330b3702e39f695a846cc0d39344e52))
* **web:** veil the night side of the map in the hourly view ([91d3c77](https://github.com/meteojoy/app/commit/91d3c77e635f2f8f09e073dd6849ff4b38ae7d0d))

## [0.4.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.3.0...meteojoy-app-v0.4.0) (2026-12-21)


### Features

* **web:** label the temperature factor as feels-like ([b7cc9b7](https://github.com/meteojoy/app/commit/b7cc9b794677f3aaddef9a477adaf973a58a1b72))

## [0.3.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.2.0...meteojoy-app-v0.3.0) (2026-12-10)


### Features

* **web:** layer selector, WebGL1 fallback and map e2e tests ([7198d60](https://github.com/meteojoy/app/commit/7198d60721f106f7dc1af4990683795e036bebb2))

## [0.2.0](https://github.com/meteojoy/app/compare/meteojoy-app-v0.1.0...meteojoy-app-v0.2.0) (2026-12-09)


### Features

* **web:** map with the activity index layer and a time slider ([5d3c0bc](https://github.com/meteojoy/app/commit/5d3c0bc8dbe4e7687974a01c87ac29df6978e1e4))

## 0.1.0 (2026-12-09)


### Features

* **contracts:** add manifest and latest.json schema v1 ([baa6b72](https://github.com/meteojoy/app/commit/baa6b726615b002a6ca679f11848bae8754e6d30))
