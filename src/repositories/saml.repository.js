import { prisma } from "../configs/prisma-client.config.js";
import { ErrorCode } from "../enums/errorcode.enum.js";
import AppError from "../utils/app-error.utils.js";

class SamlRepository{
    findExternalIdentity=async(provider,issuer,subject)=>{
        return prisma.externalIdentity.findUnique({
            where:{
                provider_providerIssuer_providerSubject:{
                    provider,
                    providerIssuer:issuer,
                    providerSubject:subject
                }
            },
            include:{
                user:true
            }
        })
    }

    createSamlUser=async(samlUserData)=>{
        const result=await prisma.$transaction(async(tx)=>{
            // create the saml user 
            const createdUserInfo=await tx.user.create({
                data:{
                    name:samlUserData.name,
                    email:samlUserData.email,
                    password:null
                }
            });

            // get the default role info
            const getDefaultRoleInfo=await tx.role.findUnique({
                where:{
                    roleName:"USER"
                },
                select:{
                    id:true
                }
            });

            //check the default role is exist or not.
            if(!getDefaultRoleInfo){
                throw new AppError("Default USER role is not configured",400,ErrorCode.BAD_REQUEST);
            }

            //map the role with created saml user
            await tx.userRole.create({
                data:{
                    userId:createdUserInfo.id,
                    roleId:getDefaultRoleInfo.id
                }
            });

            //create the external identity
            await tx.externalIdentity.create({
                data:{
                    userId:createdUserInfo.id,
                    provider:samlUserData.provider,
                    providerIssuer: samlUserData.issuer,
                    providerSubject: samlUserData.subject
                }
            });
            return createdUserInfo;
        });
        return result;
    }
}

export default new SamlRepository();