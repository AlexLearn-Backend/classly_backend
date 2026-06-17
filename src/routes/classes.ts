import { Router } from "express";
import {
  and, desc, eq,
  getTableColumns,
  ilike, or, sql
} from "drizzle-orm";
import { db } from "../db/index.js";
import { classes, departments, subjects, user } from "../db/schema/index.js";


const classesRouter = Router();


classesRouter.get('/', async (req, res) => {
  try {
    const { search, subject, teacher, page=1, limit=10 } = req.query;

    const currentPage = Math.max(1, parseInt(String(page), 10) || 1);
    const limitPerPage = Math.min(Math.max(1, parseInt(String(limit), 10) || 10), 100);

    const offset = (currentPage - 1) * limitPerPage;

    const filterConditions = [];

    if (search) {
      const escapedSearch = String(search).replace(/[%_]/g, '\\$&');

      filterConditions.push(
        or(
          ilike(classes.name, `%${escapedSearch}%`),
          ilike(classes.inviteCode, `%${escapedSearch}%`),
        )
      );
    }

    if (subject) {
      const subjectPattern = `%${String(subject).replace(/[%_]/g, '\\$&')}%`;
      filterConditions.push(ilike(subjects.name, subjectPattern));
    }

    if (teacher) {
      const teacherPattern = `%${String(teacher).replace(/[%_]/g, '\\$&')}%`;
      filterConditions.push(ilike(user.name, teacherPattern));
    }

    const whereClause = filterConditions.length > 0
      ? and(...filterConditions)
      : undefined;
    
    const countResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(classes)
      .leftJoin(subjects, eq(classes.subjectId, subjects.id))
      .leftJoin(user, eq(classes.teacherId, user.id))
      .where(whereClause);

    const totalCount = Number(countResult[0]?.count ?? 0);

    const classesList = await db
      .select({
        ...getTableColumns(classes),
        subject: { ...getTableColumns(subjects) },
        teacher: {
          id: user.id,
          name: user.name,
          image: user.image,
        }
      })
      .from(classes)
      .leftJoin(subjects, eq(classes.subjectId, subjects.id))
      .leftJoin(user, eq(classes.teacherId, user.id))
      .where(whereClause)
      .orderBy(desc(classes.createdAt))
      .offset(offset)
      .limit(limitPerPage);

    res.json({
      data: classesList,
      pagination: {
        page: currentPage,
        limit: limitPerPage,
        total: totalCount,
        totalPages: Math.ceil(totalCount / limitPerPage)
      }
    });

  }
  catch (e) {
    console.error(`GET /classes error ${e}`);
    res.status(500).json({
      message: "Error fetching classes"
    })
  }
})


classesRouter.get('/:id', async (req, res) => {
  try {
    const classId = Number(req.params.id);

    if (!Number.isFinite(classId))
      return res.status(400).json({ error: "Invalid class Id" })

    const [classDetails] = await db
      .select({
        ...getTableColumns(classes),
        subject: {
          ...getTableColumns(subjects)
        },
        department: {
          ...getTableColumns(departments)
        },
        teacher: {
          ...getTableColumns(user)
        }
      })
      .from(classes)
      .leftJoin( subjects, eq(classes.subjectId, subjects.id) )
      .leftJoin( user, eq(classes.teacherId, user.id) )
      .leftJoin( departments, eq(subjects.departmentId, departments.id) )
      .where( eq(classes.id, classId) )
    
    if (!classDetails)
      return res.status(404).json({ error: "No class found!" })

    res.status(200).json({
      data: classDetails
    })

  }
  catch (e) {
    console.error(`Error in GET /classes/:id : ${e}`);
    res.status(500).json({ message: "An error occurred when fetching class details!" })
  }
})


classesRouter.post('/', async (req, res) => {
  try {
    const [ createdClass ] = await db
      .insert(classes)
      .values({
        ...req.body,
        inviteCode: Math.random().toString(36).substring(2,9),
        schedules: []
      })
      .returning({ id: classes.id });
    
    if (!createdClass) throw new Error('Failed to create class: no record returned');

    res.status(201).json({
      data: createdClass
    });

  }
  catch (e) {
    console.error(`POST /classes error ${e}`);
    res.status(500).json({
      message: "Error creating class"
    })
  }
})


export default classesRouter;