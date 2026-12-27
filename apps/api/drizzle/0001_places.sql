CREATE TABLE "place" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"name_en" text DEFAULT '' NOT NULL,
	"name_hu" text DEFAULT '' NOT NULL,
	"lat" real NOT NULL,
	"lon" real NOT NULL,
	"importance" real NOT NULL,
	"country" text DEFAULT '' NOT NULL,
	"region" text DEFAULT '' NOT NULL,
	"region_en" text DEFAULT '' NOT NULL,
	"region_hu" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "place_name" (
	"place_id" text NOT NULL,
	"name" text NOT NULL,
	"importance" real NOT NULL,
	"lat" real NOT NULL,
	"lon" real NOT NULL,
	CONSTRAINT "place_name_place_id_name_pk" PRIMARY KEY("place_id","name")
);
--> statement-breakpoint
CREATE TABLE "place_vocab" (
	"word" text PRIMARY KEY NOT NULL,
	"first" text NOT NULL,
	"len" smallint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "place_word" (
	"place_id" text NOT NULL,
	"word" text NOT NULL,
	"importance" real NOT NULL,
	"lat" real NOT NULL,
	"lon" real NOT NULL,
	"name_words" smallint NOT NULL,
	CONSTRAINT "place_word_place_id_word_pk" PRIMARY KEY("place_id","word")
);
--> statement-breakpoint
ALTER TABLE "place_name" ADD CONSTRAINT "place_name_place_id_place_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."place"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "place_word" ADD CONSTRAINT "place_word_place_id_place_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."place"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "place_name_trgm" ON "place_name" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "place_name_prefix" ON "place_name" USING btree ("name" text_pattern_ops);--> statement-breakpoint
CREATE INDEX "place_vocab_first_len" ON "place_vocab" USING btree ("first","len");--> statement-breakpoint
CREATE INDEX "place_word_prefix" ON "place_word" USING btree ("word" text_pattern_ops);