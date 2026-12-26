"use strict";
// Jedi Trivia question bank (40 questions across 4 difficulty tiers).
// Edit, add, or remove entries below to customize your contest.
// Each item needs:
//   id:         unique string identifier
//   difficulty: "easy" | "medium" | "difficult" | "extreme"
//   question:   prompt shown on the Main iPad
//   choices:    array of 2-6 multiple-choice answers shown on Contestant iPads
//   answer:     0-based index of the correct choice in `choices`
self.TRIVIA_BANK = [
  // ── EASY (10) ──────────────────────────────────────────────────────────────
  {
    id: "e01",
    difficulty: "easy",
    question: "What desert planet is Luke Skywalker's childhood home?",
    choices: ["Jakku", "Tatooine", "Geonosis", "Jedha"],
    answer: 1
  },
  {
    id: "e02",
    difficulty: "easy",
    question: "What is the name of Han Solo's YT-1300 freighter?",
    choices: ["Ghost", "Razor Crest", "Outrider", "Millennium Falcon"],
    answer: 3
  },
  {
    id: "e03",
    difficulty: "easy",
    question: "On which swamp planet did Yoda train Luke Skywalker?",
    choices: ["Endor", "Naboo", "Dagobah", "Kashyyyk"],
    answer: 2
  },
  {
    id: "e04",
    difficulty: "easy",
    question: "What color is Mace Windu's lightsaber blade?",
    choices: ["Blue", "Green", "Purple", "Yellow"],
    answer: 2
  },
  {
    id: "e05",
    difficulty: "easy",
    question: "Who built the protocol droid C-3PO?",
    choices: ["Owen Lars", "Bail Organa", "Obi-Wan Kenobi", "Anakin Skywalker"],
    answer: 3
  },
  {
    id: "e06",
    difficulty: "easy",
    question: "On which icy planet was the Rebel Alliance's Echo Base located?",
    choices: ["Ilum", "Crait", "Starkiller Base", "Hoth"],
    answer: 3
  },
  {
    id: "e07",
    difficulty: "easy",
    question: "Which Sith Lord wielded a double-bladed red lightsaber on Naboo?",
    choices: ["Darth Maul", "Count Dooku", "Darth Vader", "Darth Bane"],
    answer: 0
  },
  {
    id: "e08",
    difficulty: "easy",
    question: "Which forest moon held the second Death Star's shield generator?",
    choices: ["Yavin 4", "Endor", "Scarif", "Takodana"],
    answer: 1
  },
  {
    id: "e09",
    difficulty: "easy",
    question: "What crystal powers a Jedi's lightsaber?",
    choices: ["Kyber crystal", "Beskar core", "Coaxium shard", "Tibanna cell"],
    answer: 0
  },
  {
    id: "e10",
    difficulty: "easy",
    question: "Who first began training Luke Skywalker in the ways of the Force?",
    choices: ["Mace Windu", "Qui-Gon Jinn", "Bail Organa", "Obi-Wan Kenobi"],
    answer: 3
  },

  // ── MEDIUM (10) ────────────────────────────────────────────────────────────
  {
    id: "m01",
    difficulty: "medium",
    question: "Which Jedi Master trained Obi-Wan Kenobi?",
    choices: ["Qui-Gon Jinn", "Mace Windu", "Plo Koon", "Ki-Adi-Mundi"],
    answer: 0
  },
  {
    id: "m02",
    difficulty: "medium",
    question: "Which planet is the homeworld of Chewbacca and the Wookiees?",
    choices: ["Corellia", "Kashyyyk", "Dathomir", "Mandalore"],
    answer: 1
  },
  {
    id: "m03",
    difficulty: "medium",
    question: "Who was Anakin Skywalker's Padawan during the Clone Wars?",
    choices: ["Ahsoka Tano", "Barriss Offee", "Ezra Bridger", "Cal Kestis"],
    answer: 0
  },
  {
    id: "m04",
    difficulty: "medium",
    question: "Which ocean planet housed the Republic's cloning facilities?",
    choices: ["Mon Cala", "Scarif", "Kamino", "Ahch-To"],
    answer: 2
  },
  {
    id: "m05",
    difficulty: "medium",
    question: "What is the name of the cloud-bound mining colony run by Lando Calrissian?",
    choices: ["Canto Bight", "Mos Eisley", "Cloud City", "Tipoca City"],
    answer: 2
  },
  {
    id: "m06",
    difficulty: "medium",
    question: "Which bounty hunter served as the genetic template for the clone army?",
    choices: ["Jango Fett", "Cad Bane", "Bossk", "IG-88"],
    answer: 0
  },
  {
    id: "m07",
    difficulty: "medium",
    question: "What type of droid is R2-D2?",
    choices: ["Protocol droid", "Battle droid", "Astromech droid", "Assassin droid"],
    answer: 2
  },
  {
    id: "m08",
    difficulty: "medium",
    question: "Which moon hosted the Rebel Alliance base in A New Hope?",
    choices: ["Dantooine", "Yavin 4", "Lothal", "Onderon"],
    answer: 1
  },
  {
    id: "m09",
    difficulty: "medium",
    question: "Which city-covered planet hosted the Jedi Temple?",
    choices: ["Alderaan", "Coruscant", "Hosnian Prime", "Chandrila"],
    answer: 1
  },
  {
    id: "m10",
    difficulty: "medium",
    question: "What is the name of Boba Fett's Firespray starship?",
    choices: ["Scimitar", "Hound's Tooth", "TIE Advanced", "Slave I"],
    answer: 3
  },

  // ── DIFFICULT (10) ─────────────────────────────────────────────────────────
  {
    id: "d01",
    difficulty: "difficult",
    question: "What is the name of Count Dooku's Sith persona?",
    choices: ["Darth Plagueis", "Darth Tyranus", "Darth Malak", "Darth Revan"],
    answer: 1
  },
  {
    id: "d02",
    difficulty: "difficult",
    question: "Which planet was the secret Imperial archive holding the Death Star plans?",
    choices: ["Eadu", "Jedha", "Scarif", "Wobani"],
    answer: 2
  },
  {
    id: "d03",
    difficulty: "difficult",
    question: "What species is Grand Admiral Thrawn?",
    choices: ["Chiss", "Pantoran", "Duros", "Mirialan"],
    answer: 0
  },
  {
    id: "d04",
    difficulty: "difficult",
    question: "Which Jedi Master was the chief librarian of the Jedi Archives on Coruscant?",
    choices: ["Shaak Ti", "Luminara Unduli", "Depa Billaba", "Jocasta Nu"],
    answer: 3
  },
  {
    id: "d05",
    difficulty: "difficult",
    question: "What was the designation of the Clone Captain who served under Anakin Skywalker?",
    choices: ["CC-2224", "CT-7567", "CT-5555", "CC-3636"],
    answer: 1
  },
  {
    id: "d06",
    difficulty: "difficult",
    question: "Which icy planet was the traditional Jedi site for The Gathering of kyber crystals?",
    choices: ["Ilum", "Mygeeto", "Rhen Var", "Orto Plutonia"],
    answer: 0
  },
  {
    id: "d07",
    difficulty: "difficult",
    question: "What is the name of the Republic capital city on Kamino?",
    choices: ["Theed", "Tipoca City", "Coronet", "Iziz"],
    answer: 1
  },
  {
    id: "d08",
    difficulty: "difficult",
    question: "Which lightsaber form is known for its acrobatic, aggressive style used by Yoda?",
    choices: ["Form II · Makashi", "Form III · Soresu", "Form IV · Ataru", "Form VI · Niman"],
    answer: 2
  },
  {
    id: "d09",
    difficulty: "difficult",
    question: "What is the name of Darth Vader's Executor-class Super Star Destroyer?",
    choices: ["Devastator", "Chimaera", "Avenger", "Executor"],
    answer: 3
  },
  {
    id: "d10",
    difficulty: "difficult",
    question: "Which volcanic planet in the Outer Rim is home to Darth Vader's fortress?",
    choices: ["Mustafar", "Sullust", "Umbara", "Dathomir"],
    answer: 0
  },

  // ── EXTREME (10) ───────────────────────────────────────────────────────────
  {
    id: "x01",
    difficulty: "extreme",
    question: "What was the exact detention block and cell number where Princess Leia was held on the Death Star?",
    choices: ["Block AA-23, Cell 2187", "Block BB-14, Cell 1138", "Block AA-23, Cell 3263", "Block CC-09, Cell 2187"],
    answer: 0
  },
  {
    id: "x02",
    difficulty: "extreme",
    question: "What is the name of the Sith Lord who established the Rule of Two a thousand years before the Clone Wars?",
    choices: ["Darth Momin", "Darth Bane", "Darth Tenebrous", "Darth Nihilus"],
    answer: 1
  },
  {
    id: "x03",
    difficulty: "extreme",
    question: "Which Kel Dor Jedi Master discovered Ahsoka Tano on Shili and brought her to the Jedi Order?",
    choices: ["Kit Fisto", "Saesee Tiin", "Plo Koon", "Agen Kolar"],
    answer: 2
  },
  {
    id: "x04",
    difficulty: "extreme",
    question: "What was the designation of the trash compactor on the Death Star where Luke, Leia, Han, and Chewbacca were trapped?",
    choices: ["Unit 1138", "Unit 2187", "Unit 4210", "Unit 3263827"],
    answer: 3
  },
  {
    id: "x05",
    difficulty: "extreme",
    question: "Which Jedi Master ordered the creation of the clone army on Kamino before his mysterious death?",
    choices: ["Sifo-Dyas", "Yaddle", "Eeth Koth", "Even Piell"],
    answer: 0
  },
  {
    id: "x06",
    difficulty: "extreme",
    question: "What is the name of the ancient, invisible Force-sensitive planet that is the origin of the Jedi Order's first temple?",
    choices: ["Tython", "Ahch-To", "Mortis", "Lothal"],
    answer: 1
  },
  {
    id: "x07",
    difficulty: "extreme",
    question: "What is the name of the Corellian shipwright corporation that manufactured the Millennium Falcon?",
    choices: ["Kuat Drive Yards", "Incom Corporation", "Corellian Engineering Corp.", "Sienar Fleet Systems"],
    answer: 2
  },
  {
    id: "x08",
    difficulty: "extreme",
    question: "Which Clone Trooper uncovered the inhibitor chip conspiracy before being silenced on Coruscant?",
    choices: ["Echo (CT-1409)", "Waxer (CT-21-0408)", "Hevy (CT-782)", "Fives (CT-5555)"],
    answer: 3
  },
  {
    id: "x09",
    difficulty: "extreme",
    question: "What is the canonical name of the ancient Sith homeworld visited by Yoda in The Clone Wars?",
    choices: ["Moraband", "Exegol", "Malachor", "Ziost"],
    answer: 0
  },
  {
    id: "x10",
    difficulty: "extreme",
    question: "What was the call sign of Wedge Antilles during the Battle of Yavin?",
    choices: ["Red Five", "Red Two", "Red Three", "Gold Leader"],
    answer: 1
  }
];
