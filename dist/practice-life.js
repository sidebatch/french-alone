// Brackets mark only the missing part. The unmasked text is also used for
// listening, recall and the full sentence at the end of a home round.
const relatedGrammar={
  quantity:['quantity','numbers'],
  customOrder:['articles','partitive-articles'],
  price:['questions','inversion'],
  stock:['avoir','partitive-articles'],
  duration:['time-prepositions'],
  changeTrain:['infinitive','spatial-prepositions']
};
function item(lessonId,context,ko,text,note,options={}) {
  const blank=text.match(/\[([^\]]+)\]/);
  const full=blank?text.replace(blank[0],blank[1]):text;
  const accepted=[...(options.accepted||[])];
  if(/^Je voudrais /.test(full) && lessonId!=='appointment') {
    for(const form of [full,...accepted])for(const verb of ['plaît','plait'])
      accepted.push(form.replace(/\.$/,', s’il vous '+verb+'.'));
  }
  const q={lessonId,context,ko,full,answer:blank?blank[1]:full,kind:'input',note,hint:note,...options,accepted};
  if(relatedGrammar[lessonId])q.grammarIds=relatedGrammar[lessonId];
  if(blank)q.cue=text.replace(blank[0],'___');
  if(options.choices)q.kind='choice';
  if(q.kind==='order')q.tiles=full.replace(/[.,?!]/g,'').split(' ');
  return q;
}
const choice=(...choices)=>({choices});
const order={kind:'order'};
const gloss=(glossary,...accepted)=>({glossary,accepted});
const also=(...accepted)=>({accepted});
const cafe=[
  item('takeaway','주문대에서','커피 한 잔 포장해 주세요.','Je voudrais un café [à] emporter.','가져갈 때는 à와 emporter를 붙여 말해요.',choice('à','en','au')),
  item('takeaway','자리를 잡고','여기서 마실게요.','Je vais boire [sur] place.','그 자리에서 먹고 마실 때는 sur place를 써요.'),
  item('customOrder','설탕을 빼고 싶어요','설탕 없는 차 한 잔 주세요.','Je voudrais un thé [sans] sucre.','빼고 싶은 재료 앞에 sans를 넣어요.'),
  item('customOrder','우유를 곁들여요','우유를 넣은 커피 한 잔 주세요.','Je voudrais un café avec du lait.','우유를 조금 넣을 때는 avec du lait를 써요.',{...order,accepted:['Je voudrais un café au lait.']}),
  item('pouvoir','카드를 꺼내며','카드로 계산해도 될까요?','Je [peux] payer par carte ?','주어가 je일 때 pouvoir를 바꾸고 payer는 원형으로 둬요.',{...choice('peux','peut','pouvez'),accepted:['Est-ce que je peux payer par carte ?','Puis-je payer par carte ?','Je peux régler par carte ?']}),
  item('takeaway','포장 주문','핫초콜릿 한 잔 포장해 주세요.','Je voudrais un chocolat chaud à [emporter].','포장 주문은 음료 이름 뒤에 à emporter를 붙여요.'),
  item('pouvoir','친구와 각자 계산해요','따로 계산해도 될까요?','On peut payer séparément ?','on은 여러 사람을 가리켜도 동사는 단수 peut예요.',{...order,accepted:['Est-ce qu’on peut payer séparément ?','Nous pouvons payer séparément ?']}),
  item('customOrder','얼음은 빼 주세요','얼음 없는 물 한 잔 주세요.','Je voudrais un verre d’eau [sans] glaçons.','얼음 조각은 보통 복수로 glaçons라고 해요.',also('Je voudrais un verre d’eau sans glace.')),
  item('takeaway','기차를 타기 전에','차 한 잔 포장해 주세요.','Je voudrais un thé à emporter.','음료를 먼저 말한 다음 포장 여부를 덧붙여요.'),
  item('pouvoir','계산대에서','현금으로 내도 될까요?','Je peux payer en espèces ?','현금은 복수형 espèces를 쓰고 앞에 en을 붙여요.',gloss('en espèces = 현금으로','Est-ce que je peux payer en espèces ?','Puis-je payer en espèces ?','Je peux régler en espèces ?'))
];
const cafeExtra=[
  item('takeaway','아침 주문','크루아상 하나 포장해 주세요.','Je voudrais un croissant à [emporter].','빵도 음료처럼 à emporter로 포장을 부탁해요.'),
  item('pouvoir','일행과 함께','같이 계산해도 될까요?','On [peut] payer ensemble ?','주어 on에는 peut를 쓰고 ensemble은 함께라는 뜻이에요.',also('Est-ce qu’on peut payer ensemble ?','Nous pouvons payer ensemble ?')),
  item('customOrder','레몬을 곁들여요','레몬을 넣은 차 한 잔 주세요.','Je voudrais un thé avec du citron.','재료를 넣어 달라고 할 때 avec를 써요.',{...order,accepted:['Je voudrais un thé au citron.']}),
  item('customOrder','뜨거운 음료 주문','설탕 없는 커피 한 잔 주세요.','Je voudrais un café sans sucre.','설탕을 빼려면 sans 뒤에 sucre를 놓아요.'),
  item('takeaway','두 사람의 주문','커피 두 잔 포장해 주세요.','Je voudrais deux cafés à emporter.','두 잔이므로 cafés의 끝에 s를 붙여요.',also('Je voudrais 2 cafés à emporter.')),
  item('pouvoir','휴대폰을 보여 주며','휴대폰으로 결제해도 될까요?','Je peux payer avec mon téléphone ?','지불에 쓰는 도구는 avec로 이어 말할 수 있어요.',gloss('mon téléphone = 내 휴대폰','Est-ce que je peux payer avec mon téléphone ?','Puis-je payer avec mon téléphone ?')),
  item('takeaway','매장에서 먹어요','여기서 먹을게요.','Je vais manger sur place.','먹겠다는 계획은 Je vais manger로 시작해요.'),
  item('customOrder','따뜻한 음료를 주문해요','우유 없는 핫초콜릿 한 잔 주세요.','Je voudrais un chocolat chaud sans lait.','음료 이름 뒤에 sans lait를 덧붙여요.'),
  item('pouvoir','먼저 나가야 해요','지금 계산해도 될까요?','Je peux payer maintenant ?','지금이라는 시간은 maintenant으로 표현해요.',also('Est-ce que je peux payer maintenant ?','Puis-je payer maintenant ?','Je peux régler maintenant ?')),
  item('takeaway','점심을 사 가요','샌드위치 하나와 커피 한 잔 포장해 주세요.','Je voudrais un sandwich et un café à emporter.','두 메뉴를 et로 잇고 끝에 포장 요청을 붙여요.',also('Je voudrais un café et un sandwich à emporter.'))
];

const market=[
  item('quantity','과일 가게에서','사과 1킬로 주세요.','Je voudrais un kilo [de] pommes.','무게와 품목 사이에는 de가 와요.',{...choice('de','des','du'),accepted:['Je voudrais 1 kg de pommes.']}),
  item('quantity','채소 가게에서','토마토 2킬로 주세요.','Je voudrais deux [kilos] de tomates.','둘 이상이면 무게 단위에도 복수 표시를 해요.',also('Je voudrais 2 kg de tomates.','Je voudrais 2 kilos de tomates.')),
  item('stock','과일을 찾고 있어요','딸기 있나요?','Vous [avez] des fraises ?','손님이 직원에게 물을 때 주어 vous에 맞게 avoir를 바꿔요.',also('Est-ce que vous avez des fraises ?','Avez-vous des fraises ?')),
  item('quantity','음료 코너에서','물 한 병 주세요.','Je voudrais une bouteille d’eau.','bouteille는 여성 명사이고 모음 앞의 de는 d’가 돼요.',order),
  item('price','과일 한 개를 가리키며','이 사과는 얼마예요?','Combien [coûte] cette pomme ?','한 개의 가격을 물으면 동사를 단수로 써요.',{...choice('coûte','coûtent','coûtez'),accepted:['Cette pomme coûte combien ?','Elle coûte combien, cette pomme ?']}),
  item('price','복숭아 여러 개를 가리키며','이 복숭아들은 얼마예요?','Combien [coûtent] ces pêches ?','복수 주어 ces pêches에는 동사 끝에 ent가 필요해요.',also('Ces pêches coûtent combien ?')),
  item('stock','유제품 코너에서','신선한 우유 있나요?','Vous avez du lait frais ?','양을 정하지 않은 우유에는 du를 써요.',{...order,accepted:['Avez-vous du lait frais ?','Est-ce que vous avez du lait frais ?']}),
  item('quantity','계산대 옆에서','오렌지 주스 한 병 주세요.','Je voudrais une bouteille [de] jus d’orange.','jus는 자음 소리로 시작해서 de를 줄이지 않아요.'),
  item('price','진열대에서','이 치즈는 얼마예요?','Combien coûte ce fromage ?','남성 단수 fromage 앞에는 ce를 써요.',gloss('fromage = 치즈','Ce fromage coûte combien ?')),
  item('quantity','치즈 가게에서','치즈 200그램 주세요.','Je voudrais deux cents grammes de fromage.','cent를 100의 배수로 쓰고 뒤에 다른 숫자가 없으면 cents가 돼요.',gloss('gramme = 그램','Je voudrais 200 grammes de fromage.','Je voudrais 200 g de fromage.'))
];
const marketExtra=[
  item('quantity','과일을 사요','오렌지 1킬로 주세요.','Je voudrais un kilo [d’]oranges.','모음 앞에서 de는 d’로 줄여요.',also('Je voudrais 1 kg d’oranges.')),
  item('stock','빵 코너에서','통밀빵 있나요?','Vous avez [du] pain complet ?','정해진 수량 없이 빵을 찾을 때 남성 단수 부분관사를 써요.',also('Avez-vous du pain complet ?','Est-ce que vous avez du pain complet ?')),
  item('price','꽃 가게에서','이 꽃들은 얼마예요?','Combien coûtent ces fleurs ?','여러 송이라 ces와 coûtent를 함께 써요.',{...order,accepted:['Ces fleurs coûtent combien ?']}),
  item('quantity','아침 식사를 준비해요','우유 1리터 주세요.','Je voudrais un litre de lait.','litre 뒤에는 de를 쓰고 우유는 lait예요.',also('Je voudrais 1 litre de lait.','Je voudrais 1 l de lait.')),
  item('stock','봉투가 필요해요','종이봉투 있나요?','Vous avez des sacs en papier ?','재료를 말할 때는 명사 뒤에 en과 재료명을 붙여요.',gloss('en papier = 종이로 된','Avez-vous des sacs en papier ?','Est-ce que vous avez des sacs en papier ?','Vous avez un sac en papier ?')),
  item('price','포도 가격표가 안 보여요','포도 1킬로는 얼마예요?','Combien coûte un kilo de raisin ?','기준이 한 킬로라서 동사는 단수로 써요.',gloss('raisin = 포도','Un kilo de raisin coûte combien ?','Combien coûte le kilo de raisin ?')),
  item('quantity','식료품점에서','쌀 한 봉지 주세요.','Je voudrais un paquet de riz.','포장 단위 paquet 뒤에 de와 품목을 붙여요.',gloss('un paquet = 한 봉지')),
  item('stock','아침 시장에서','달걀 있나요?','Vous avez des œufs ?','달걀 여러 개는 œufs예요. 앞에는 des를 써요.',also('Avez-vous des œufs ?','Est-ce que vous avez des œufs ?','Vous avez des oeufs ?','Avez-vous des oeufs ?','Est-ce que vous avez des oeufs ?')),
  item('price','빵값을 확인해요','이 바게트는 얼마예요?','Combien coûte cette baguette ?','baguette는 여성 명사라서 cette를 써요.',also('Cette baguette coûte combien ?')),
  item('quantity','채소를 더 사요','감자 2킬로 주세요.','Je voudrais deux kilos de pommes de terre.','감자의 복수형은 pommes de terre예요. terre는 그대로 둬요.',gloss('une pomme de terre = 감자 한 개','Je voudrais 2 kg de pommes de terre.','Je voudrais 2 kilos de pommes de terre.'))
];

const transit=[
  item('schedule','기차역에서','다음 기차는 몇 시에 출발하나요?','À quelle heure [part] le prochain train ?','출발하는 기차 한 대가 주어이므로 partir의 3인칭 단수를 써요.',{...choice('part','pars','partent'),accepted:['Le prochain train part à quelle heure ?','À quelle heure est-ce que le prochain train part ?']}),
  item('schedule','안내 방송을 듣고','기차가 10분 지연됐어요.','Le train a dix minutes [de] retard.','지연된 시간 뒤에 de retard를 붙여요.',also('Le train a 10 minutes de retard.','Le train a un retard de dix minutes.')),
  item('changeTrain','환승역을 물어요','어디에서 갈아타야 하나요?','Où est-ce que je dois [changer] ?','dois 뒤에 갈아타다는 뜻의 동사원형을 놓아요.',also('Où dois-je changer ?','Je dois changer où ?','Où faut-il changer ?')),
  item('changeTrain','공항까지 가요','공항에 가려면 버스를 타야 해요.','Pour aller à l’aéroport, je dois prendre le bus.','목적은 pour와 동사원형으로, 타야 한다는 말은 je dois prendre로 표현해요.',{...order,accepted:['Je dois prendre le bus pour aller à l’aéroport.','Pour aller à l’aéroport, il faut prendre le bus.']}),
  item('siPresent','기차를 놓칠까 걱정돼요','기차를 놓치면 택시를 탈 거예요.','Si je [rate] le train, je prendrai un taxi.','실현 가능한 조건의 si 뒤는 현재형, 결과는 단순미래로 써요.',{...choice('rate','raterai','ratais'),accepted:['Je prendrai un taxi si je rate le train.','Si je manque le train, je prendrai un taxi.']}),
  item('schedule','친구에게 알려요','우리 기차는 정오에 도착해요.','Notre train [arrive] à midi.','시간표에 있는 도착 시각은 현재형으로 말해도 돼요.',also('À midi, notre train arrive.')),
  item('changeTrain','지하철 안에서','다음 역에서 내려야 해요.','Je dois descendre à la prochaine station.','탈것에서 내리다는 descendre, 지하철역은 station이에요.',{...order,accepted:['Il faut que je descende à la prochaine station.']}),
  item('siPresent','일행과 이동해요','버스가 늦으면 우리는 걸을 거예요.','Si le bus est en retard, nous [marcherons].','nous의 단순미래는 동사원형 marcher 뒤에 ons를 붙여요.',also('Nous marcherons si le bus est en retard.','Si le bus est en retard, on marchera.')),
  item('schedule','막차를 확인해요','마지막 지하철은 몇 시에 출발하나요?','À quelle heure part le dernier métro ?','시간을 묻는 말 뒤에 partir와 주어를 놓아요.',gloss('le dernier métro = 마지막 지하철','Le dernier métro part à quelle heure ?','À quelle heure est-ce que le dernier métro part ?')),
  item('changeTrain','환승을 안내해요','리옹에 가려면 파리에서 기차를 갈아타야 해요.','Pour aller à Lyon, il faut changer de train à Paris.','목적지와 환승 도시 앞에는 모두 à를 쓰고 탈것 앞에는 de를 써요.',gloss('changer de train = 기차를 갈아타다','Il faut changer de train à Paris pour aller à Lyon.','Pour aller à Lyon, je dois changer de train à Paris.','Je dois changer de train à Paris pour aller à Lyon.'))
];
const transitExtra=[
  item('schedule','버스 정류장에서','첫 버스는 몇 시에 도착하나요?','À quelle heure [arrive] le premier bus ?','도착 시각을 물을 때는 arriver를 써요.',also('Le premier bus arrive à quelle heure ?','À quelle heure est-ce que le premier bus arrive ?')),
  item('changeTrain','버스를 타고 있어요','다음 정류장에서 내려야 해요.','Je dois descendre [au] prochain arrêt.','남성 명사 arrêt 앞에 형용사 prochain이 오면 à와 le가 합쳐져요.',also('Il faut que je descende au prochain arrêt.')),
  item('siPresent','날씨에 따라 결정해요','비가 오면 지하철을 탈 거예요.','S’il pleut, je prendrai le métro.','si와 il은 이어서 s’il로 쓰고 결과에는 단순미래를 써요.',{...order,accepted:['Je prendrai le métro s’il pleut.']}),
  item('changeTrain','역무원에게 물어요','어디에서 버스를 갈아타야 하나요?','Où dois-je changer de bus ?','갈아타는 교통수단을 changer de 뒤에 놓아요.',also('Où est-ce que je dois changer de bus ?','Je dois changer de bus où ?','Où faut-il changer de bus ?')),
  item('schedule','마중 나올 사람에게','우리 기차가 20분 지연됐어요.','Notre train a vingt minutes de retard.','notre train 다음에 avoir와 지연된 시간을 붙여요.',also('Notre train a 20 minutes de retard.','Notre train a un retard de vingt minutes.')),
  item('siPresent','막차를 놓칠 수도 있어요','마지막 버스를 놓치면 걸어서 집에 갈 거예요.','Si je rate le dernier bus, je rentrerai à pied.','조건은 현재형, 집에 돌아갈 일은 단순미래로 써요.',gloss('rentrer à pied = 걸어서 귀가하다','Je rentrerai à pied si je rate le dernier bus.','Si je manque le dernier bus, je rentrerai à pied.')),
  item('schedule','행선지를 확인해요','파리행 기차는 몇 시에 출발하나요?','À quelle heure part le train pour Paris ?','기차의 목적지는 pour 뒤에 도시 이름으로 나타내요.',also('Le train pour Paris part à quelle heure ?','À quelle heure est-ce que le train pour Paris part ?')),
  item('changeTrain','친구에게 길을 알려 줘요','역에 가려면 2호선을 타야 해요.','Pour aller à la gare, il faut prendre la ligne deux.','노선 번호는 ligne 뒤에 놓고 gare 앞에는 à la를 써요.',gloss('la ligne = 노선','Pour aller à la gare, il faut prendre la ligne 2.','Il faut prendre la ligne 2 pour aller à la gare.','Il faut prendre la ligne deux pour aller à la gare.')),
  item('siPresent','역에서 기다리기로 해요','일찍 도착하면 역에서 널 기다릴게.','Si j’arrive tôt, je t’attendrai à la gare.','기다릴 상대를 동사 앞에 두고 모음 앞에서 te를 줄여요.',gloss('tôt = 일찍','Je t’attendrai à la gare si j’arrive tôt.')),
  item('changeTrain','노선을 확인해요','공항에 가려면 갈아타야 하나요?','Est-ce que je dois changer pour aller à l’aéroport ?','질문은 est-ce que로 시작하고 목적은 pour로 연결해요.',also('Dois-je changer pour aller à l’aéroport ?','Je dois changer pour aller à l’aéroport ?','Faut-il changer pour aller à l’aéroport ?'))
];

const clinic=[
  item('appointment','병원에 전화해요','진료 예약을 하고 싶습니다.','Je voudrais [prendre] rendez-vous.','예약을 잡을 때 prendre와 rendez-vous 사이에 관사를 생략할 수 있어요.',{...choice('prendre','prends','prenez'),accepted:['Je voudrais prendre un rendez-vous.','J’aimerais prendre rendez-vous.']}),
  item('appointment','접수대에서','10시에 예약이 있어요.','J’ai rendez-vous [à] dix heures.','잡혀 있는 약속은 avoir rendez-vous, 시각 앞에는 à를 써요.',also('J’ai rendez-vous à 10 h.','J’ai rendez-vous à 10h.','J’ai rendez-vous à 10 heures.','J’ai un rendez-vous à dix heures.')),
  item('pain','진료실에서','머리가 아파요.','J’ai mal [à la] tête.','여성 단수 tête 앞에서는 à와 la를 따로 써요.'),
  item('duration','언제부터 아팠는지 말해요','어제부터 목이 아파요.','J’ai mal à la gorge depuis hier.','지금도 계속되는 상태는 현재형과 depuis로 나타내요.',{...order,accepted:['Depuis hier, j’ai mal à la gorge.']}),
  item('pain','아픈 부위를 말해요','등이 아파요.','J’ai mal [au] dos.','남성 단수 dos 앞에서 à와 le가 합쳐져요.',choice('au','à la','aux')),
  item('duration','증상이 시작된 시점','오늘 아침부터 열이 나요.','J’ai de la fièvre [depuis] ce matin.','시작한 시점부터 지금까지 이어질 때 쓰는 전치사예요.',also('Depuis ce matin, j’ai de la fièvre.')),
  item('appointment','예약 날짜를 바꾸고 싶어요','예약을 변경하고 싶습니다.','Je voudrais déplacer mon rendez-vous.','예약 일정을 옮긴다는 말은 déplacer를 써요.',{...order,accepted:['Je voudrais changer mon rendez-vous.','J’aimerais déplacer mon rendez-vous.']}),
  item('pain','양쪽 귀를 가리키며','양쪽 귀가 아파요.','J’ai mal [aux] oreilles.','복수 명사 앞에서는 à와 les가 합쳐져요.',also('J’ai mal aux deux oreilles.')),
  item('duration','기침이 계속돼요','사흘 전부터 기침을 하고 있어요.','Je tousse depuis trois jours.','기침이 지금도 계속되므로 현재형 tousse를 써요.',gloss('tousser = 기침하다','Je tousse depuis 3 jours.','Depuis trois jours, je tousse.','Ça fait trois jours que je tousse.')),
  item('appointment','일정이 생겼어요','내일 예약을 취소하고 싶습니다.','Je voudrais annuler mon rendez-vous de demain.','내일로 잡힌 예약이라는 뜻은 rendez-vous 뒤에 de demain을 붙여요.',gloss('annuler = 취소하다','J’aimerais annuler mon rendez-vous de demain.','Je souhaiterais annuler mon rendez-vous de demain.'))
];
const clinicExtra=[
  item('appointment','전화로 일정을 물어요','월요일에 예약을 잡고 싶습니다.','Je voudrais prendre rendez-vous [pour] lundi.','희망하는 예약 날짜를 pour 뒤에 놓아요.',also('Je voudrais prendre un rendez-vous pour lundi.','J’aimerais prendre rendez-vous pour lundi.')),
  item('pain','아픈 부위를 짚어요','배가 아파요.','J’ai mal [au] ventre.','ventre는 남성 단수라서 à와 le가 합쳐져요.'),
  item('duration','통증이 계속돼요','이틀 전부터 머리가 아파요.','J’ai mal à la tête depuis deux jours.','계속된 기간은 depuis 뒤에 숫자와 jours로 나타내요.',{...order,accepted:['Depuis deux jours, j’ai mal à la tête.','J’ai mal à la tête depuis 2 jours.']}),
  item('pain','걷고 나서','양발이 아파요.','J’ai mal aux pieds.','두 발을 가리키므로 pieds를 복수로 쓰고 앞에 aux를 붙여요.',also('J’ai mal aux deux pieds.')),
  item('appointment','오후로 옮겨요','예약을 오후로 옮기고 싶습니다.','Je voudrais déplacer mon rendez-vous dans l’après-midi.','오후 중 어느 때로 옮길지 말할 때 dans l’après-midi를 써요.',gloss('l’après-midi = 오후','J’aimerais déplacer mon rendez-vous dans l’après-midi.','Je voudrais déplacer mon rendez-vous à l’après-midi.')),
  item('duration','접수할 때','어제저녁부터 열이 나요.','J’ai de la fièvre depuis hier soir.','열이 난다는 표현에는 avoir와 de la fièvre를 써요.',also('Depuis hier soir, j’ai de la fièvre.')),
  item('pain','무릎을 가리켜요','오른쪽 무릎이 아파요.','J’ai mal au genou droit.','오른쪽을 뜻하는 droit는 남성 명사 genou 뒤에 놓아요.',gloss('le genou = 무릎')),
  item('appointment','예약 확인','오늘 오후에 예약이 있어요.','J’ai rendez-vous cet après-midi.','모음 앞에서 남성 단수 ce가 cet로 바뀌어요.',also('J’ai un rendez-vous cet après-midi.','Cet après-midi, j’ai rendez-vous.')),
  item('duration','의사가 물어요','언제부터 기침을 하시나요?','Depuis quand est-ce que vous toussez ?','시작 시점을 묻는 말은 depuis quand이에요.',also('Depuis quand toussez-vous ?','Vous toussez depuis quand ?','Depuis quand vous toussez ?')),
  item('duration','증상 두 가지를 말해요','어제부터 목이 아프고 기침이 나요.','Depuis hier, j’ai mal à la gorge et je tousse.','두 상태를 et로 연결하고 시작 시점을 문장 앞에 놓아요.',also('J’ai mal à la gorge et je tousse depuis hier.','Depuis hier, je tousse et j’ai mal à la gorge.','Je tousse et j’ai mal à la gorge depuis hier.'))
];

export const lifeUnits=[
  {id:'daily-shopping',filterLabel:'카페·장보기',level:'beginner',title:'카페와 시장에서',description:'포장 주문 · 가격과 수량',packs:['cafe-counter','market']},
  {id:'daily-services',filterLabel:'교통·병원',level:'intermediate',title:'이동과 진료 예약',description:'교통편과 환승 · 병원 접수와 증상',packs:['transit','clinic']}
];

function course(id,title,subtitle,pattern,icon,color,rule,caution,questions,extra){
  const level=lifeUnits.find(unit=>unit.packs.includes(id)).level;
  return {meta:{id,title,subtitle,pattern,icon,color,level,promise:rule,guide:{rule,caution}},
    questions:questions.map((q,i)=>i===9?{...q,transfer:true}:q),
    extra:extra.map(q=>({...q,focus:1+questions.findIndex(base=>base.lessonId===q.lessonId)}))};
}
export const lifeCourses=[
  course('cafe-counter','카페에서 포장하고 계산하기','포장 · 재료 변경 · 결제','À emporter','coffee','peach','주문에 원하는 조건을 붙이고 결제 방법을 물어봐요.','매장에서는 sur place, 포장할 때는 à emporter를 써요.',cafe,cafeExtra),
  course('market','시장에서 장보기','수량 · 재고 · 가격','Combien coûte… ?','bag','mint','원하는 양과 품목을 말하고 가격을 물어봐요.','무게나 용량을 말한 뒤에 de를 놓아요.',market,marketExtra),
  course('transit','기차와 버스 갈아타기','시간표 · 환승 · 조건문','Si + 현재형','compass','lavender','시간을 확인하고 이동 계획을 조건문으로 말해 봐요.','가능한 조건의 si 뒤에는 현재형을 써요.',transit,transitExtra),
  course('clinic','병원에서 예약하고 증상 말하기','진료 예약 · 통증 · 기간','Depuis + 시점이나 기간','heart','peach','진료 일정을 조정하고 증상을 설명해요.','지금도 이어지는 상태는 현재형을 써요.',clinic,clinicExtra)
];
