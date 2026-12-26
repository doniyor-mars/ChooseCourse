-- Isolated test databases lack these pre-028 production records referenced by 036–037.
insert into centers(name,publication,verification)
select n,'published','verified' from (values ('Cambridge Learning Center'),('Najot Ta’lim'),
 ('Inter Nation English School'),('Светофор'),('PROWEB'),('King’s Academy'),('SoS Academy'),('Mars IT School')) t(n)
where not exists(select from centers where name=n);
