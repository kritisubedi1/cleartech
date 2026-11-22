-- CT-31: who wrote each question, so graders never grade their own questions.
-- The UPDATEs copy `author` from question-bank/*.yaml, so a database that must not be
-- re-seeded (the pilot laptop) gets it from `npm run db:deploy` alone.
ALTER TABLE "questions" ADD COLUMN "author" TEXT;

UPDATE "questions" SET "author" = 'Swapnali Subhash Kudale' WHERE "slug" = 'complexity-amortized-dynamic-array';
UPDATE "questions" SET "author" = 'Swapnali Subhash Kudale' WHERE "slug" = 'complexity-binary-search-time-space';
UPDATE "questions" SET "author" = 'Yixuan Liu' WHERE "slug" = 'complexity-growth-rates';
UPDATE "questions" SET "author" = 'Yixuan Liu' WHERE "slug" = 'complexity-merge-sort-recurrence';
UPDATE "questions" SET "author" = 'Yixuan Liu' WHERE "slug" = 'complexity-recursive-sum-space';
UPDATE "questions" SET "author" = 'Yixuan Liu' WHERE "slug" = 'complexity-sequential-vs-nested-loops';
UPDATE "questions" SET "author" = 'Yixuan Liu' WHERE "slug" = 'complexity-triangular-loop';
UPDATE "questions" SET "author" = 'Yixuan Liu' WHERE "slug" = 'dsa-array-vs-linked-list';
UPDATE "questions" SET "author" = 'Yixuan Liu' WHERE "slug" = 'dsa-balanced-brackets';
UPDATE "questions" SET "author" = 'Kriti Subedi' WHERE "slug" = 'dsa-bfs-vs-dfs';
UPDATE "questions" SET "author" = 'Kriti Subedi' WHERE "slug" = 'dsa-detect-cycle-linked-list';
UPDATE "questions" SET "author" = 'Kriti Subedi' WHERE "slug" = 'dsa-hash-table-collisions';
UPDATE "questions" SET "author" = 'Yixuan Liu' WHERE "slug" = 'dsa-merge-sorted-arrays';
UPDATE "questions" SET "author" = 'Yixuan Liu' WHERE "slug" = 'dsa-stack-vs-queue';
UPDATE "questions" SET "author" = 'Yixuan Liu' WHERE "slug" = 'dsa-top-k-min-heap';
UPDATE "questions" SET "author" = 'Swapnali Subhash Kudale' WHERE "slug" = 'ood-abstract-class-vs-interface';
UPDATE "questions" SET "author" = 'Swapnali Subhash Kudale' WHERE "slug" = 'ood-design-parking-lot';
UPDATE "questions" SET "author" = 'Swapnali Subhash Kudale' WHERE "slug" = 'ood-liskov-substitution';
UPDATE "questions" SET "author" = 'Swapnali Subhash Kudale' WHERE "slug" = 'ood-observer-pattern';
UPDATE "questions" SET "author" = 'Swapnali Subhash Kudale' WHERE "slug" = 'ood-open-closed-strategy';
UPDATE "questions" SET "author" = 'Swapnali Subhash Kudale' WHERE "slug" = 'ood-polymorphism';
UPDATE "questions" SET "author" = 'Swapnali Subhash Kudale' WHERE "slug" = 'ood-prefer-composition';
UPDATE "questions" SET "author" = 'Kriti Subedi' WHERE "slug" = 'systems-context-switch';
UPDATE "questions" SET "author" = 'Kriti Subedi' WHERE "slug" = 'systems-deadlock-conditions';
UPDATE "questions" SET "author" = 'Kriti Subedi' WHERE "slug" = 'systems-mutex-vs-semaphore';
UPDATE "questions" SET "author" = 'Kriti Subedi' WHERE "slug" = 'systems-process-vs-thread';
UPDATE "questions" SET "author" = 'Kriti Subedi' WHERE "slug" = 'systems-race-condition';
UPDATE "questions" SET "author" = 'Kriti Subedi' WHERE "slug" = 'systems-tcp-vs-udp';
UPDATE "questions" SET "author" = 'Kriti Subedi' WHERE "slug" = 'systems-url-to-page';
UPDATE "questions" SET "author" = 'Kriti Subedi' WHERE "slug" = 'systems-virtual-memory-paging';
