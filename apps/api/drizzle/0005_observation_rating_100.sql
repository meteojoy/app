ALTER TABLE "observation" DROP CONSTRAINT "observation_rating";--> statement-breakpoint
-- az eddigi 0–5-ös pontok az új, 0–100-as skálán
UPDATE "observation" SET "rating" = "rating" * 20;--> statement-breakpoint
ALTER TABLE "observation" ADD CONSTRAINT "observation_rating" CHECK ("observation"."rating" BETWEEN 0 AND 100);
