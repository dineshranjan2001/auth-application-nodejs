import { prisma } from "../configs/prisma-client.config.js";
import { paginate } from "../utils/paginate.utils.js";

class RoleRepository {
  create = async (roleData) => {
    return await prisma.role.create({ data: roleData });
  };

  fetchRoleByName = async (roleName) => {
    return await prisma.role.findUnique({
      where: {
        roleName,
      },
    });
  };

  fetchRoleById = async (roleId) => {
    return await prisma.role.findFirst({
      where: {
        id: roleId,
      },
    });
  };

  getAllRoles = async (filter) => {
    return await paginate(
      prisma.role,
      {
        where: {},
        select: {
          id: true,
          roleName: true,
          roleDescription: true,
          createdAt: true,
        },
      },
      {
        page: filter.page,
        limit: filter.limit,
        search: filter.search,
        searchFields: ["roleName"],
        sortBy: filter.sortBy,
        sortOrder: filter.sortOrder,
        allowedSortFields: ["roleName", "roleDescription", "createdAt"],
      },
    );
  };

  update = async (roleId, roleData) => {
    return await prisma.role.update({
      where: {
        id: roleId,
      },
      data: roleData,
    });
  };

  assignRoleToUser = async (userId, roleId) => {
    return await prisma.userRole.create({
      data: {
        userId,
        roleId,
      },
    });
  };

  revokeRoleFromUser = async (userId, roleId) => {
    return await prisma.userRole.delete({
      where: {
        userId_roleId:{
          userId,
          roleId
        },
      },
    });
  };
}

export default new RoleRepository();
