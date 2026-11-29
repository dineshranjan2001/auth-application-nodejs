export async function paginate(model,args={},options={}){
  const {
    page=1,
    limit=10,
    search='',
    searchFields=[],
    sortBy='createdAt',
    sortOrder='desc',
    allowedSortFields=['createdAt']
  }=options;

  const parsedPage=parseInt(page);
  const parsedLimit=parseInt(limit);
  const currentPage=Math.max(1, Number.isNaN(parsedPage) ? 1 : parsedPage);
  const currentLimit=Math.min(100,Number.isNaN(parsedLimit) ? 10 : parsedLimit);
  const skip=(currentPage-1)*currentLimit;


  // dynamic search condition (OR across searchable fields)
  const searchCondition=search && searchFields.length>0?{
    OR:searchFields.map((field)=>({
      [field]:{contains:search,mode:'insensitive'}
    }))
  }:{};
  
  //Combine base `where` filters with search condition
  const where={
    AND:[args.where || {},searchCondition]
  };

  // Validate sort field against allowlist to prevent Prisma errors/injection
  const validatedSortField=allowedSortFields.includes(sortBy)?sortBy:allowedSortFields[0];
  const validatedSortOrder=sortOrder?.toLowerCase()==='asc'? 'asc' : 'desc';

  const[data,totalRecords]=await Promise.all([
      model.findMany({
        ...args,
        where,
        skip,
        take:currentLimit,
        orderBy:{[validatedSortField]:validatedSortOrder}
      }),
    model.count({ where }),
  ]);

  const totalPages=Math.ceil(totalRecords/currentLimit);

  return{
    data,
    meta:{
      totalRecords,
      totalPages,
      currentPage,
      limit:currentLimit,
      hasNextPage:currentPage<totalPages,
      hasPreviousPage:currentPage>1
    }
  }
  
}
