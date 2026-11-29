import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import bcrypt from "bcrypt";


const connectionString=process.env.DATABASE_URL;
const pool=new Pool({connectionString});
const adapter=new PrismaPg(pool);
const prisma=new PrismaClient({adapter});


const permissions=[
    { permissionCode: "user:create", permissionDescription: "Create users" },
    { permissionCode: "user:read", permissionDescription: "View users" },
    { permissionCode: "user:update", permissionDescription: "Update users" },
    { permissionCode: "user:delete", permissionDescription: "Delete users" },

    { permissionCode: "role:create", permissionDescription: "Create Roles" },
    { permissionCode: "role:read", permissionDescription: "View Roles" },
    { permissionCode: "role:update", permissionDescription: "Update Roles" },
    { permissionCode: "role:delete", permissionDescription: "Delete Roles" },
    { permissionCode: "role:assign", permissionDescription: "Assign Roles" },
    { permissionCode: "role:revoke", permissionDescription: "Revoke Roles" },

    { permissionCode: "employee:create", permissionDescription: "Create employees" },
    { permissionCode: "employee:read", permissionDescription: "View employees" },
    { permissionCode: "employee:update", permissionDescription: "Update employees" },
    { permissionCode: "employee:delete", permissionDescription: "Delete employees" },
    { permissionCode: "employee:read:own", permissionDescription: "View own employee profile" },
    { permissionCode: "employee:update:own", permissionDescription: "Update own employee profile" },
];

const roles=[
    {roleName:"USER",roleDescription:"Standard User Access"},
    {roleName:"ADMIN",roleDescription:"Full access to the application"}
];

const users=[
    {name:"Dinesh Ranjan Biswal",email:"dineshranjanbiswal@gmail.com",password:"Dinesh@1234"},
    {name:"Kshirabdhi Tanaya Aich",email:"kshirabdhitanayaaich@gmail.com",password:"Punam@1234"},
    {name:"Varun Kumar Vudatha",email:"varunkumarvudatha@gmail.com",password:"Varun@1234"}
];


(async()=>{
    console.log("Starting database seeding....");
    await prisma.$transaction(async(tx)=>{
        console.log("Starting user seeding into database.");
        const createdUserinfos=[];
        for(const user of users){
            const hashedPassword=await bcrypt.hash(user.password,12);
            createdUserinfos.push(await tx.user.upsert({
                where:{
                    name:user.name,
                    email:user.email
                },
                update:{
                    name:user.name,
                    email:user.email,
                    password:hashedPassword
                },
                create:{
                    name:user.name,
                    email:user.email,
                    password:hashedPassword
                }
            }));  
        }
        console.log("Users seeded successfully.");

        console.log("Starting role seeding into database.");
        const roleInfos=[]
        for(const role of roles){
            roleInfos.push(await tx.role.upsert({
                where:{
                    roleName:role.roleName
                },
                update:{
                    roleDescription:role.roleDescription
                },
                create:{
                    roleName:role.roleName,
                    roleDescription:role.roleDescription
                }
            }));
        }
        console.log("Roles seeded successfully.");

        console.log("Starting user-role seeding into database.");
        const adminRole=roleInfos.find((roleInfo)=>roleInfo.roleName==="ADMIN");
        const userRole=roleInfos.find((roleInfo)=>roleInfo.roleName!=="ADMIN");
        const userRoleMap=createdUserinfos.map((user)=>({
            userId:user.id,
            roleId:(user.email==="varunkumarvudatha@gmail.com")?adminRole.id: userRole.id
        }));

        await tx.userRole.createMany({
            data:userRoleMap,
            skipDuplicates:true
        });

        console.log("User-role seeded successfully.");

        
        console.log("Starting permission seeding into database.");
        const createdPermissionInfos=[]
        for(const permission of permissions){
            createdPermissionInfos.push(await tx.permission.upsert({
                where:{
                    permissionCode:permission.permissionCode
                },
                update:{
                    permissionDescription:permission.permissionDescription
                },
                create:{
                    permissionCode:permission.permissionCode,
                    permissionDescription:permission.permissionDescription
                }
            }));
        }
        console.log("Permissions seeded successfully.");

         console.log("Starting role-permission seeding into database.");
        const roleAdminPermissionMap=createdPermissionInfos.map((permission)=>({
            roleId:adminRole.id,
            permissionId:permission.id
        }));

         const roleUserPermissionMap=createdPermissionInfos
         .filter((permission)=>["user:read","user:update","role:read"].includes(permission.permissionCode))
         .map((permission)=>({
            roleId:userRole.id,
            permissionId:permission.id
        }));

        await tx.rolePermission.createMany({
            data:[...roleAdminPermissionMap,...roleUserPermissionMap],
            skipDuplicates:true
        });
        console.log("Role-Permissions seeded successfully.");

    });
})().catch((error)=>{
    console.log("Database seeding failed : ",error);
    process.exitCode=1;
}).finally(async()=>{
    await prisma.$disconnect();
    await pool.end()
});

