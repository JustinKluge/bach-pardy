// The built-in clues. Anything changed in the game's own editor is saved on top of these.
// a: '' means "no answer saved": the game then shows `live`, so the clue is answered out loud.
const VALUES = { 1: [200, 400, 600, 800, 1000], 2: [400, 800, 1200, 1600, 2000] };
const CATS = [
  // Round one: the people in the room
  { round: 1, id: 'bride', name: 'The Bride', clues: [
    { q: "This was Cat's very first job.", a: '', hint: 'What is her first job?', live: 'Cat, tell us!' },
    { q: 'This song gets her on the dance floor every single time.', a: '', hint: 'What is her song?', live: 'Cat, tell us! Then play it.' },
    { q: "As a kid, she told everyone she'd grow up to be this.", a: '', hint: 'What is her childhood dream job?', live: 'Cat, tell us!' },
    { q: "Her friends call her this, and there's a story behind it.", a: '', hint: 'What is her nickname?', live: 'Cat, tell us the story!' },
    { q: "She'd rather we didn't bring up this phase from her past.", a: '', hint: 'What is the phase?', live: 'Cat, confess!' } ] },
  { round: 1, id: 'groom', name: 'The Groom', clues: [
    { q: "This team has broken Zach's heart more than any person has.", a: '', hint: 'Who are the ...?', live: 'Zach, tell us!' },
    { q: "It's his go-to drink order when the night is just getting started.", a: '', hint: 'What is his drink?', live: 'Zach, tell us!' },
    { q: "He will defend this movie to anyone who'll listen.", a: '', hint: 'What is the movie?', live: 'Zach, defend it!' },
    { q: "He's convinced he's great at this. His friends disagree.", a: '', hint: 'What is his "talent"?', live: "Zach's friends, tell us!" },
    { q: 'This is the most trouble he got into growing up.', a: '', hint: 'What is the story?', live: 'Zach, confess!' } ] },
  { round: 1, id: 'couple', name: 'The Couple', clues: [
    { q: 'This is where the two of them first met.', a: '', hint: 'What is the place?', live: 'Cat and Zach, tell us!' },
    { q: 'This person said "I love you" first.', a: '', hint: 'Who is Cat? / Who is Zach?', live: 'On three, Cat and Zach both point!' },
    { q: 'This is how they spent their first date.', a: '', hint: 'What is their first date?', live: 'Cat and Zach, tell us!' },
    { q: "Zach has three cats in his life. He's marrying one. These are the other two.", a: 'Who are Bonnie and Clyde?', hint: '', live: '' },
    { q: 'This was her honest first impression of him.', a: '', hint: 'What is her first impression?', live: 'Cat, be honest!' } ] },
  { round: 1, id: 'her', name: 'Her Crew', clues: [
    { q: 'This guest has known Cat the longest.', a: '', hint: 'Who is ...?', live: 'Cat, who is it?' },
    { q: 'This friend met Cat in the most unexpected way.', a: '', hint: 'Who is ...? Tell us the story!', live: 'Cat, who is it? Tell us the story!' },
    { q: 'Somebody in her crew has a hidden talent. Name the person and the talent.', a: '', hint: 'Who is ...? Prove it!', live: 'Her crew, who is it? Prove it!' },
    { q: "If Cat got one phone call from jail, she'd call this person.", a: '', hint: 'Who is ...?', live: 'Cat, who is it?' },
    { q: 'One of her crew tells two truths and a lie, right now. Spot the lie.', a: '', hint: 'What is the lie?', live: 'Which one was the lie?' } ] },
  { round: 1, id: 'his', name: 'His Crew', clues: [
    { q: 'This guest has known Zach the longest.', a: '', hint: 'Who is ...?', live: 'Zach, who is it?' },
    { q: 'This friend has seen Zach at his absolute worst.', a: '', hint: 'Who is ...? Tell us the story!', live: 'Zach, who is it? Tell us the story!' },
    { q: 'Somebody in his crew has a surprising claim to fame. Name the person and the claim.', a: '', hint: 'Who is ...?', live: 'His crew, who is it?' },
    { q: 'This person is most likely to give a toast nobody approved.', a: '', hint: 'Who is ...?', live: 'Zach, who is it?' },
    { q: 'One of his crew tells two truths and a lie, right now. Spot the lie.', a: '', hint: 'What is the lie?', live: 'Which one was the lie?' } ] },
  { round: 1, id: 'room', name: 'Who in the Room', clues: [
    { q: 'This person traveled the farthest to be here.', a: 'Compare miles! The farthest traveler is your answer.', hint: '', live: '' },
    { q: 'This person has the next birthday.', a: 'Call out your dates! The closest birthday is your answer.', hint: '', live: '' },
    { q: 'This person has been to the most weddings.', a: 'Show of hands! The highest count is your answer.', hint: '', live: '' },
    { q: 'Find one thing a person from her crew and a person from his crew have in common.', a: 'The host decides if it counts. "We both like food" does not.', hint: '', live: '' },
    { q: 'Name three people from the other crew, plus one fact about each.', a: 'The three people you named get the final say.', hint: '', live: '' } ] },
  // Round two: real trivia, twice the money
  { round: 2, id: 'startcat', name: 'Starts with Cat', clues: [
    { q: 'Give this little crawler a few weeks and it turns into a butterfly.', a: 'What is a caterpillar?' },
    { q: 'Medieval armies used this machine to hurl rocks over castle walls.', a: 'What is a catapult?' },
    { q: "It's a whiskered fish, or someone online who isn't who they say they are.", a: 'What is a catfish?' },
    { q: 'In a 1950s hit, The Four Preps sang that this island is "26 miles across the sea."', a: 'What is Catalina?' },
    { q: 'From the Greek for "cleansing," it\'s the release you feel after a really good cry.', a: 'What is catharsis?' } ] },
  { round: 2, id: 'rhymezach', name: 'Rhymes with Zach', clues: [
    { q: 'This McDonald\'s burger has two beef patties, special sauce and an extra slice of bun in the middle.', a: 'What is a Big Mac?' },
    { q: "He's 7 foot 1, he won four NBA titles, and he seems to be in every other commercial.", a: 'Who is Shaq?' },
    { q: "A duck has been quacking this insurance company's name on TV for years.", a: 'What is Aflac?' },
    { q: 'Spell this small paddled boat backward and you get the same word.', a: 'What is a kayak?' },
    { q: 'Twelve signs make up this circle, starting with Aries.', a: 'What is the zodiac?' } ] },
  { round: 2, id: 'duos', name: 'Partners in Crime', clues: [
    { q: "Batman's sidekick, he shares his name with a red-breasted bird.", a: 'Who is Robin?' },
    { q: 'This doctor shared 221B Baker Street with Sherlock Holmes.', a: 'Who is Dr. Watson?' },
    { q: 'Paul Newman and Robert Redford played this pair of outlaws in 1969.', a: 'Who are Butch Cassidy and the Sundance Kid?' },
    { q: 'Geena Davis and Susan Sarandon hit the road as these two in 1991.', a: 'Who are Thelma and Louise?' },
    { q: 'The real Bonnie and Clyde met their end in 1934 on a back road in this state.', a: 'What is Louisiana?' } ] },
  { round: 2, id: 'wed', name: 'Wedding Bells', clues: [
    { q: 'Something old, something new, something borrowed and something this.', a: 'What is blue?' },
    { q: 'Couples often freeze the top layer of this to eat on their first anniversary.', a: 'What is the wedding cake?' },
    { q: 'Queen Victoria made this dress color the fashion when she married in 1840.', a: 'What is white?' },
    { q: "It's the traditional gift for a first anniversary.", a: 'What is paper?' },
    { q: '"Here Comes the Bride" comes from the opera "Lohengrin," by this German composer.', a: 'Who is Richard Wagner?' } ] },
  { round: 2, id: 'love', name: 'Love Songs', clues: [
    { q: 'Romeo and Juliet get a happy ending in this 2008 Taylor Swift hit.', a: 'What is "Love Story"?' },
    { q: 'She was "Crazy in Love" with Jay-Z in 2003, and married him in 2008.', a: 'Who is Beyoncé?' },
    { q: 'This one-word Ed Sheeran song from 2017 is a first-dance favorite.', a: 'What is "Perfect"?' },
    { q: 'Whitney Houston made "I Will Always Love You" huge, but this country star wrote it.', a: 'Who is Dolly Parton?' },
    { q: "It's the title song of Etta James's 1960 debut album, and a first-dance classic.", a: 'What is "At Last"?' } ] },
  { round: 2, id: 'ohio', name: 'Oh, Ohio', clues: [
    { q: "It's Ohio's capital, and home of the Buckeyes.", a: 'What is Columbus?' },
    { q: "Cleveland's lakefront Hall of Fame honors this kind of music.", a: 'What is rock and roll?' },
    { q: 'This city near Malvern is home to the Pro Football Hall of Fame.', a: 'What is Canton?' },
    { q: 'This astronaut from Wapakoneta, Ohio, took one small step in 1969.', a: 'Who is Neil Armstrong?' },
    { q: 'This roller coaster park in Sandusky has been going since 1870.', a: 'What is Cedar Point?' } ] }
];
const FINAL = { name: 'Happily Ever After', q: 'At the wedding, this person will cry first.', a: '', hint: 'Who is ...?', live: 'Cat and Zach, reveal your vote!' };
const CHAT = [
  'How did you meet Cat or Zach?',
  "What's your best Cat or Zach story that's safe to tell here?",
  "What's something nobody in this room knows about you?",
  "What's the worst dance move you own? Show us.",
  'What is your one piece of marriage advice for Cat and Zach?',
  "Who here would you take on a road trip, and who isn't allowed to drive?",
  'What were you like at 16? One sentence.',
  'What song do you want to hear at the wedding?'
];
const PARTY = 'Starring Cat & Zach';
const THEMES = [
  { id: 'classic', name: 'Classic TV', img: 'img/classic-s.jpg', alt: 'A TV game show stage with a wall of blue screens', tag: 'The get-to-know-you game, straight from the studio' },
  { id: 'crime', name: 'Partners in Crime', img: 'img/cats-s.jpg', big: 'img/cats.jpg', alt: 'Two cats dressed as 1920s outlaws', tag: 'The get-to-know-you game for partners in crime' },
  { id: 'cabin', name: 'Cabin Fever', img: 'img/cabin-s.jpg', big: 'img/cabin.jpg', alt: 'A snowy cabin at night with two cats in the window', tag: 'The get-to-know-you game for cozy winter nights' },
  { id: 'disco', name: 'Disco', img: 'img/disco-s.jpg', big: 'img/disco.jpg', alt: 'A mirror ball throwing pink and blue light', tag: 'The get-to-know-you game for both sides of the aisle' }
];

// Music styles and effect sets, chosen under "Music and sounds". Every tune is original.
const PACKS = [
  ['theme', 'Match the theme', 'Changes with the look'], ['classic', 'Studio classic', 'Light and plucky'], ['sixties', '1960s', 'Vibes and bongos'], ['eighties', '1980s', 'Synthesizers'],
  ['nineties', '1990s', 'Swinging big band'], ['primetime', 'Primetime', 'Full orchestra'], ['own', 'My own', 'Use your files']
];
const KITS = [['studio', 'Studio', 'Bells and marimba'], ['synth', '1980s', 'Blips and blasters'], ['bells', 'Old-school', 'Bells and buzzers'], ['quiet', 'Quiet', 'Beeps and board only'], ['off', 'Off', 'Silent']];
const MOMENTS = [['open', 'Opening'], ['bed', 'While teams think'], ['think', 'Final 30 seconds']];
const NOISES = [['ring', 'Ring in'], ['right', 'Right'], ['wrong', 'Wrong'], ['time', "Time's up"], ['double', 'Daily Double'], ['fill', 'Board'], ['cat', 'Category']];
