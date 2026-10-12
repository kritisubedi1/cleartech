-- AlterTable
ALTER TABLE "login_accounts" ADD COLUMN     "userId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "login_accounts_userId_key" ON "login_accounts"("userId");

-- AddForeignKey
ALTER TABLE "login_accounts" ADD CONSTRAINT "login_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
