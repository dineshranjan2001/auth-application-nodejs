-- AlterTable
ALTER TABLE "external_identity" ADD COLUMN     "provider_user_id" TEXT;

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "saml_idp_issuer" TEXT,
ADD COLUMN     "saml_name_id" TEXT,
ADD COLUMN     "saml_name_id_format" TEXT,
ADD COLUMN     "saml_name_qualifier" TEXT,
ADD COLUMN     "saml_session_index" TEXT,
ADD COLUMN     "saml_sp_name_qualifier" TEXT;
