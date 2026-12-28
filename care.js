// Health content, in our own words. Sources are linked beside each item; see RESEARCH.md for the dates read.
const HD = 'https://www.healthdirect.gov.au/';

// Pregnancy, Birth and Baby (Australian Government), week by week pages: [baby, you].
export const WEEKS = {
  5: ['The brain and spinal cord are starting to form, and the heart usually starts beating around now.', 'Your period is late and your breasts may feel fuller. Some people feel sick or need the toilet more.'],
  6: ['Growth is fast. The jaw and eyes are starting, along with the buds that become arms and legs.', 'Tiredness, tender breasts and nausea are common. Morning sickness can come at any time of day.'],
  7: ['The head is much bigger than the body, and nostrils and lips are forming.', 'Changing hormones can make you more emotional. Constipation is common, so water and fibre help.'],
  8: ['Hands are forming at the ends of the arms, and fingers are starting to grow.', 'Your uterus is about the size of a tennis ball. Morning sickness is often at its worst about now.'],
  9: ['Tiny muscles now let the baby move. Taste buds are forming.', 'A bump probably does not show yet. Your skin may be oilier or drier than usual.'],
  10: ['The early tail has gone. There are arms, legs, and tiny fingers and toes.', 'Your uterus is about the size of an orange, and clothes may feel tighter.'],
  11: ['Bones are starting to harden and nail beds are in place. Small movements can show on a scan.', 'Morning sickness often starts to settle. Clear or white discharge without a strong smell is normal.'],
  12: ['Organs, muscles, limbs and bones are all in place. The baby swallows fluid and passes urine.', 'There is less pressure on your bladder. You may feel less tired.'],
  13: ['The baby can move its arms and legs, make a fist and suck its thumb.', 'The second trimester begins. You may feel stretching in your tummy and groin.'],
  14: ['Reflexes are working: hands and feet curl when touched. The face is easier to recognise.', 'Many people have more energy now.'],
  15: ['The baby is starting to hear, including your heartbeat and voice. Fine hair covers the skin.', 'More blood is moving around your body, which can cause bleeding gums or a blood nose.'],
  16: ['Joints work and the face can make expressions. A growth spurt is about to start.', 'You may feel the first movements, especially if you have been pregnant before. Many people do not yet.'],
  17: ['Taste buds work, and the lines that become fingerprints are appearing.', 'A dark line may form down your tummy. It is called the linea nigra.'],
  18: ['The baby can yawn and hiccup, and has eyebrows and fingernails.', 'You may feel light-headed when you stand up, so get up slowly.'],
  19: ['The baby has clear sleep and wake times. A white, waxy coating protects the skin.', 'Most people look pregnant by now. Your feet may grow as ligaments stretch.'],
  20: ['Fingerprints have formed, and the baby can hear sounds from outside.', 'You are halfway. The top of your uterus is about level with your belly button.'],
  21: ['Arms and legs are now more in proportion, and soft hair is growing on the head.', 'Heartburn is common. Smaller meals can help. Tell your doctor or midwife if it is severe.'],
  22: ['Eyelashes have grown, and movements are getting stronger.', 'Backache, bloating, bleeding gums and stretch marks are all common.'],
  23: ['The baby is practising breathing movements and knows your voice.', 'You may leak a little urine when you cough or laugh. Pelvic floor exercises help.'],
  24: ['Eyes respond to light, and taste is getting sharper.', 'You should be feeling movements by now. If you have not, see your doctor or midwife.'],
  25: ['The eyelids open for the first time about now.', 'Leg cramps at night are common. Stretching the leg can ease them.'],
  26: ['The baby can suck, see, hear and taste, and is starting to put on fat and muscle.', 'Your balance is shifting, so take care not to trip. Backache is common.'],
  27: ['Muscles have developed, but the baby is still thin. Lots of weight goes on over the next month.', 'Stretch marks may appear on your tummy, thighs or breasts.'],
  28: ['The major organ systems are developed, and loud noises may startle the baby.', 'The third trimester begins. Appointments usually become more frequent.'],
  29: ['Bone marrow is now making red blood cells.', 'You may feel breathless at times. Talk to your doctor or midwife if you are very out of breath.'],
  30: ['The baby is storing fat, and the fine body hair is disappearing.', 'Standing or sitting for long may be uncomfortable. Flat shoes and good posture help your back.'],
  31: ['The eyes can open and focus.', 'Feeling tired and more emotional is common. Speak to someone if low mood lasts over two weeks.'],
  32: ['Weight has almost doubled in the past four weeks. Most babies are head down by now.', 'Pelvic pain can make moving harder. Tell your doctor or midwife if there is a lot.'],
  33: ['The baby can suck and swallow, and is storing iron for after birth.', 'Swelling, leg cramps and heartburn may increase.'],
  34: ['Bones are hardening, but the skull stays soft for the birth.', 'Tiredness often returns. Rest when you can.'],
  35: ['It is a tight fit, but the baby should still move in the usual pattern.', 'You may have practice contractions, called Braxton Hicks.'],
  36: ['The baby’s head may move down into your pelvis.', 'More discharge is normal. Tell your midwife if it smells, is green or brown, or itches.'],
  37: ['The baby is now full term, with mature lungs and a firm grip.', 'Your breasts may leak colostrum, the first milk.'],
  38: ['The baby is ready to be born.', 'Labour could start any time to 42 weeks. Strong, regular contractions lasting a minute or more are a sign.'],
  39: ['The brain is still growing very quickly.', 'You may have a “show” of mucus. If you are bleeding, call your doctor or midwife straight away.'],
  40: ['Bones are well developed, though the skull stays flexible for the birth.', 'Few babies arrive on their due date. Your doctor or midwife will check you both if you go over.']
};

// Short facts for the daily card, one per day: [text, source name, link].
export const FACTS = [
  ['Day 1 of your cycle is the first day of your period, not the day it ends.', 'healthdirect', HD + 'menstruation'],
  ['Irregular periods affect about 1 in 5 women of reproductive age.', 'healthdirect', HD + 'irregular-periods'],
  ['The average cycle was 29.3 days in a study of more than 600,000 cycles, not the textbook 28.', 'Bull 2019', 'https://doi.org/10.1038/s41746-019-0152-7'],
  ['Period pain that stops you going to work or school is a good reason to see a doctor.', 'healthdirect', HD + 'painful-periods'],
  ['Changing a pad or tampon every 1 to 2 hours is a sign of heavy bleeding.', 'healthdirect', HD + 'heavy-periods'],
  ['A typical period lasts 3 to 7 days.', 'healthdirect', HD + 'irregular-periods'],
  ['Only about 3 in 10 women had all their fertile days between days 10 and 17.', 'Wilcox 2000', 'https://doi.org/10.1136/bmj.321.7271.1259'],
  ['A record of your pain, bleeding and dates helps a doctor work out the cause.', 'healthdirect', HD + 'painful-periods']
];

// Symptom check. Level 2 means care today, 1 means book a doctor. Adult items are hidden from under-16s.
export const CHECKS = [
  { id: 'heavy', name: 'Heavy or unexpected bleeding', src: [['Heavy periods', HD + 'heavy-periods'], ['Vaginal bleeding', HD + 'vaginal-bleeding']], ask: 'why the bleeding is heavy, and whether to test your iron', signs: [
    [2, 'I need to change my pad or tampon every hour'], [2, 'I feel dizzy, weak, sick or feverish, or I collapsed'], [2, 'It is suddenly much heavier than usual'], [2, 'I am bleeding heavily and could be pregnant', 1], [2, 'I have strong tummy, pelvic or shoulder pain with heavy bleeding'], [2, 'I am passing large clots with heavy bleeding'],
    [1, 'I change a pad or tampon every 1 to 2 hours'], [1, 'My periods last more than 8 days'], [1, 'I bleed through my clothes'], [1, 'I bleed between periods'], [1, 'I bleed after sex', 1]] },
  { id: 'pain', name: 'Period or pelvic pain', src: [['Painful periods', HD + 'painful-periods'], ['Endometriosis', HD + 'endometriosis']], ask: 'endometriosis and other causes of pelvic pain', signs: [
    [2, 'The pain is sudden and severe'], [2, 'I have pain with heavy bleeding and could be pregnant', 1],
    [1, 'Pain stops me going to work or school'], [1, 'It is getting worse, lasting longer or is new for me'], [1, 'I have pain between periods'], [1, 'It hurts when I wee or poo'], [1, 'I have pain during sex', 1], [1, 'I have pain in my thigh or leg that is getting worse']] },
  { id: 'cycle', name: 'Irregular or missing periods', src: [['Irregular periods', HD + 'irregular-periods'], ['PMOS (PCOS)', HD + 'polycystic-ovarian-syndrome-pcos']], ask: 'PMOS (previously called PCOS) and other hormone causes', signs: [
    [1, 'I have had no period for 3 months or more'], [1, 'I had 8 or fewer periods in the past year'], [1, 'I am 16 or older and have never had a period'], [1, 'I have extra hair on my face, chest, tummy or back'], [1, 'My hair is thinning, or I have ongoing acne'], [1, 'I have dark, velvety patches on my neck, underarms or groin'], [1, 'I am having trouble getting pregnant', 1]] },
  { id: 'mood', name: 'Mood before a period', src: [['Premenstrual syndrome', HD + 'premenstrual-syndrome-pms']], ask: 'PMS and its severe form, PMDD', signs: [
    [3, 'I have thoughts of hurting myself or suicide'], [1, 'My mood affects daily life, school, work or relationships'], [1, 'Lifestyle changes have not helped']] },
  { id: 'discharge', name: 'Discharge or itching', src: [['Vaginal discharge', HD + 'vaginal-discharge']], ask: 'a swab to check for an infection', signs: [
    [2, 'I have heavy bleeding and discharge that smells bad'], [1, 'It smells fishy or unpleasant'], [1, 'It is green, yellow, grey or frothy'], [1, 'I have itching'], [1, 'I have a fever, or pain in my lower tummy or back'], [1, 'Sex hurts, or I bleed after sex', 1]] }
];

/* ---------- Perimenopause ---------- */
export const PERI = ['Hot flushes', 'Night sweats', 'Trouble sleeping', 'Tired', 'Headache', 'Joint pain', 'Muscle aches', 'Dryness', 'Brain fog', 'Forgetful', 'Lower sex drive', 'Mood swings', 'Anxious', 'Low'];
const STRAW = 'https://doi.org/10.1210/jc.2011-3362';
export const STAGES = {
  few: ['Still learning', 'Log at least three periods, and Fern can compare your cycles with the pattern doctors use.'],
  none: ['No clear change yet', 'Your logged cycles are not varying in the way that usually marks the start of perimenopause.'],
  early: ['Like early perimenopause', 'The length of your cycles has changed by 7 days or more, more than once. That is the usual early sign.'],
  late: ['Like later perimenopause', 'You have had a gap of 60 days or more between periods, which usually comes in the later stage.'],
  post: ['12 months without a period', 'Menopause is reached after 12 months without a period. Any bleeding after this needs a doctor’s check.']
};
export const PERI_SRC = [['Perimenopause, healthdirect', HD + 'perimenopause'], ['STRAW+10 staging, 2012', STRAW]];

/* ---------- Articles: our own summaries. Third item true = not shown to under-16s. ---------- */
const PMOS = 'PMOS (previously called PCOS)';
export const ARTICLES = [
  { id: 'pain', t: 'Period pain: what is normal?', pic: 'heat', p: ['About 8 in 10 people who have periods get period pain at some time. It is usually a cramp low in the tummy, caused by the uterus tightening as it sheds its lining.', 'It is more likely to be ordinary period pain if it comes just before or in the first two days of your period, eases with self-care, and does not stop you doing things.', 'Heat, gentle exercise and pain relief can help. A pharmacist can tell you which medicine suits you.', 'See a doctor if pain stops you going to work or school, is new, is getting worse, lasts longer than it used to, or comes between periods.'], s: [['healthdirect', HD + 'painful-periods'], ['Armour 2019', 'https://doi.org/10.1186/s12906-019-2433-8']] },
  { id: 'heavy', t: 'Heavy periods', pic: 'period', p: ['Around 1 in 4 females has heavy periods. Many put up with them, but they can be treated.', 'Signs include bleeding for more than 8 days, clots bigger than a 50 cent coin, or changing a pad or tampon every 1 to 2 hours.', 'Hormone changes, fibroids, polyps, thyroid problems and blood clotting conditions can all cause it. Often no cause is found.', 'Get care the same day if you feel dizzy or weak, or if you need to change a pad every hour.'], s: [['healthdirect', HD + 'heavy-periods'], ['healthdirect, vaginal bleeding', HD + 'vaginal-bleeding']] },
  { id: 'irregular', t: 'When periods are irregular', pic: 'calendar', p: ['Irregular periods affect about 1 in 5 women of reproductive age. Dates, length and flow can all vary.', 'See a doctor if you have had no period for 3 months, had 8 or fewer in a year, bleed between periods, or have not started by 16.', 'Your logged dates are useful evidence. Take the doctor summary from Insights with you.'], s: [['healthdirect', HD + 'irregular-periods']] },
  { id: 'pms', t: 'PMS and PMDD', pic: 'feel', p: ['PMS is a set of body and mood changes that come before a period and ease soon after it starts. Mood swings, irritability, bloating and sore breasts are common.', 'PMDD is a severe form, with stronger feelings such as anger and anxiety.', 'Regular exercise and managing stress can help. If not, doctors can offer talking therapy and medicines.', 'Doctors find a record of at least two cycles useful, which is what your log gives them.', 'If you ever think about hurting yourself, call 000 in an emergency, or Lifeline on 13 11 14.'], s: [['healthdirect', HD + 'premenstrual-syndrome-pms']] },
  { id: 'endo', t: 'Endometriosis', pic: 'care', p: ['Endometriosis is when tissue like the lining of the uterus grows elsewhere in the body, usually in the pelvis. In Australia it affects around 1 in 9 females.', 'It can cause pain with periods, with sex or when using the toilet, heavy bleeding, bloating and tiredness. Some people find it harder to get pregnant.', 'Diagnosis often takes years, so say clearly how pain affects your life. There is no cure, but treatment can ease symptoms.'], s: [['healthdirect', HD + 'endometriosis']] },
  { id: 'pmos', t: PMOS, pic: 'bloom', p: ['Polycystic ovarian syndrome was renamed polyendocrine metabolic ovarian syndrome, or PMOS, in May 2026. The condition and its treatment are the same, and you may hear both names.', 'It is a common hormone condition. Signs include irregular or missing periods, extra facial or body hair, acne and thinning hair.', 'It can make pregnancy harder and raises the risk of type 2 diabetes and heart disease, so an early check is worthwhile.', 'If you have it, turn on “I have PMOS” in Settings. Fern then allows for longer, less even cycles.'], s: [['healthdirect', HD + 'polycystic-ovarian-syndrome-pcos']] },
  { id: 'discharge', t: 'What discharge can tell you', pic: 'bud', p: ['Some discharge is normal, and it changes through your cycle and in pregnancy.', 'See a doctor if it looks or smells different from your usual, is green, yellow or frothy, or comes with itching, fever, or pain low in your tummy.'], s: [['healthdirect', HD + 'vaginal-discharge']] },
  { id: 'fertile', t: 'How fertile days work', pic: 'bloom', adult: true, p: ['Pregnancy is possible from sex on about six days in a cycle: the five days before ovulation and the day itself.', 'Those days move. In one study, only about 3 in 10 women had all of them between days 10 and 17.', 'A positive ovulation test or stretchy, clear mucus tells you more than dates alone. Temperature confirms ovulation only after it has happened.', 'None of this is reliable enough to use as contraception in Fern.'], s: [['Wilcox 1995', 'https://doi.org/10.1056/NEJM199512073332301'], ['Wilcox 2000', 'https://doi.org/10.1136/bmj.321.7271.1259']] },
  { id: 'trying', t: 'Trying for a baby', pic: 'leaf', adult: true, p: ['Sex every 1 to 2 days across your likely fertile days gives the best chance.', 'Even with good timing, about 37% of cycles led to conception in the main study, so taking several months is normal.', 'Ask for a fertility check after 12 months of trying, or after 6 months if you are 35 or older. Go sooner if your periods are irregular.'], s: [['ASRM', 'https://www.asrm.org/practice-guidance/practice-committee-documents/optimizing-natural-fertility-a-committee-opinion-2021'], ['Wilcox 1995', 'https://doi.org/10.1056/NEJM199512073332301']] },
  { id: 'peri', t: 'Understanding perimenopause', pic: 'leaf', adult: true, p: ['Perimenopause is the time leading up to your last period. It usually happens between 45 and 55 and lasts about 4 to 8 years.', 'Periods may come more or less often, and be lighter or heavier. Hot flushes, poor sleep, joint pain, dryness and mood changes are common.', 'You can still get pregnant until menopause is confirmed, so keep using contraception if you do not want to.', 'Hormone therapy and other medicines can help. See a doctor if symptoms bother you, or if bleeding is very heavy, between periods or after sex.', 'Periods stopping before 45 is early, and worth a check.'], s: [['healthdirect, perimenopause', HD + 'perimenopause'], ['healthdirect, menopause', HD + 'menopause']] },
  { id: 'cervical', t: 'Cervical screening', pic: 'care', adult: true, p: ['A cervical screening test every 5 years is advised if you are 25 to 74, have a cervix and have ever been sexually active.', 'It looks for HPV, the virus behind most changes that can become cervical cancer. You may be able to take the sample yourself.', 'You still need it if you have had the HPV vaccine, and it is safe in pregnancy.'], s: [['healthdirect', HD + 'cervical-screening-test']] }
];

/* ---------- Questions for two. Nothing medical, and every question can be skipped. ---------- */
export const QUIZ = [
  ['comfort', 'On a hard day, what helps most?', ['A hug', 'Quiet time', 'Something to eat', 'A distraction']],
  ['talk', 'When something is wrong, I would rather', ['Talk straight away', 'Talk later', 'Write it down', 'Be asked gently']],
  ['help', 'The most useful help at home is', ['Cooking', 'Cleaning', 'Errands', 'Company']],
  ['evening', 'My ideal evening in is', ['A film', 'A long talk', 'A game', 'An early night']],
  ['thanks', 'I feel most appreciated by', ['Kind words', 'Time together', 'Practical help', 'Small surprises']],
  ['cycle', 'How much should we talk about the cycle?', ['Often', 'When it matters', 'Only if asked', 'Still working it out']],
  ['move', 'A good way to get moving together is', ['A walk', 'A swim', 'Dancing', 'Stretching']],
  ['plans', 'If I need to cancel plans, please', ['Reschedule', 'Stay in with me', 'Go without me', 'Check in later']]
];
